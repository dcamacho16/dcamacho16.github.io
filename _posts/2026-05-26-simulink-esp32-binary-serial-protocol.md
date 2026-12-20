---
layout: post
title: "How I got Simulink and an ESP32 to speak the same binary language"
date: 2026-05-26 12:00:00 +0200
description: Notes from building the serial link of my Mini-HVAC project, where a Simulink model and an ESP32 running FreeRTOS swap raw C structs over USB. What I checked in MATLAB first, what broke on the real board, and what I would change.
tags: embedded simulink esp32 serial-protocol freertos matlab
categories: engineering
giscus_comments: false
related_posts: false
thumbnail: assets/img/projects/sdp-minihvac-hero.png
toc:
  beginning: true
---

{% include figure.liquid loading="eager" path="assets/img/projects/sdp-minihvac-hero.png" class="img-fluid rounded z-depth-1" zoomable=true %}

Mini-HVAC was my final project for a programmable digital systems course at UCAM. The idea is a small **hardware-in-the-loop** bench. A **Simulink** model simulates the temperature and humidity of a room and decides what the fan and heater should do, and an **ESP32-WROVER** on my desk reads a real DHT22 sensor, two potentiometers for the setpoints and a couple of buttons, and drives the actual fan and LEDs. The two sides talk over the USB serial port.

This post is about that serial link, because it ended up being the part I learned the most from. The full project (firmware, models, scripts and docs) is on GitHub at [dcamacho16/sdp-minihvac](https://github.com/dcamacho16/sdp-minihvac).

## Before any protocol, getting the board to talk to MATLAB at all

The first wall had nothing to do with bytes. I'm on a Mac with MATLAB R2025b and the Simulink Support Package for Arduino Hardware, and the hardware setup kept failing when it tried to flash the ESP32. The error was `Unable to verify flash chip connection (Invalid head of packet ...)`, right after a line saying it was changing the baud rate to 921600.

I spent a good while debugging this before I found out what was going on. MATLAB ships its own copy of `arduino-cli` and its own ESP32 core (version 2.0.11) inside its support package folder, completely separate from the Arduino IDE, and its setup always tried to upload at 921600 baud, which wasn't stable on my machine. The fix was to drop two override files into that core folder. A `platform.local.txt` forces every esptool command to 115200, and a `boards.local.txt` adds a `FlashSize` menu that the model was asking for and the core didn't define. Both files are in the repo under `config/`, and I wrote the whole thing up in the [macOS setup guide](https://github.com/dcamacho16/sdp-minihvac/blob/main/docs/11-setup-guide-macos.md) so I wouldn't have to figure it out twice.

## Two structs, nothing else on the wire

Once the board was talking, I needed Simulink and the firmware to agree on what goes over the cable. I went with the simplest thing I could think of, which was to send **C structs** as raw bytes, one struct per direction.

```c
// Simulink -> ESP32 (24 bytes)
struct PcToEsp {
  float T_sim;         // 1
  float RH_sim;        // 2
  float P_sim;         // 3
  float u_fan_sim;     // 4
  float u_heater_sim;  // 5
  float alarm_flag;    // 6 (0.0 or 1.0)
};

// ESP32 -> Simulink (32 bytes)
struct EspToPc {
  float T_real;            // 1
  float RH_real;           // 2
  float u_fan_real;        // 3
  float u_heater_real;     // 4
  float T_set;             // 5
  float RH_set;            // 6
  float mode_auto_manual;  // 7 (0.0=MANUAL, 1.0=AUTO)
  float hvac_enable;       // 8 (0.0=OFF, 1.0=ON)
};
```

Everything is a `float`, even the flags that are really just 0 or 1. Looking back, that choice saved me some trouble. With only 4-byte fields there is no padding inside the struct, so the size is always the number of fields times four, and on the Simulink side every field is just a `single`. It wastes a few bytes per flag, which at these packet sizes didn't matter.

On the ESP32 the struct itself is the wire format. Sending is one `Serial.write` of the whole struct, and receiving waits until there are at least 24 bytes in the buffer and reads them straight into a `PcToEsp`:

```cpp
if (Serial.available() >= (int)sizeof(PcToEsp)) {
  size_t n = Serial.readBytes((uint8_t *)&localCmd, sizeof(PcToEsp));
  if (n == sizeof(PcToEsp)) {
    safeUpdatePcCmd(localCmd);
    applyPCCommands(localCmd);
  }
}
```

That `available() >= sizeof(PcToEsp)` check came out of testing. Reading before the whole packet had arrived could leave me with half a struct, so the task now just waits until all 24 bytes are there.

I also added two `static_assert` lines so the firmware won't even compile if a struct changes size:

```cpp
static_assert(sizeof(PcToEsp) == 24, "PcToEsp debe medir 24 bytes");
static_assert(sizeof(EspToPc) == 32, "EspToPc debe medir 32 bytes");
```

They never actually caught anything. They were a precaution, since the Simulink side would silently read garbage if someone added a field on one end only.

In Simulink, the `TX_To_ESP32` subsystem converts its six signals to `single` and feeds them into a Byte Pack block, which outputs a `uint8` vector of 24. `RX_From_ESP32` does the reverse with a Byte Unpack block set to eight `single` outputs. The serial blocks come from the Instrument Control Toolbox, and in the Serial Configuration block I set 115200 baud, little-endian byte order and no header or terminator. Both the ESP32 and my Mac are little-endian, so the bytes of each float arrive in the same order on both sides.

## Checking the bytes in MATLAB before touching the board

Before connecting anything, I wanted to know that Simulink would produce exactly the bytes the firmware expects. MATLAB makes this easy with `typecast`, which reinterprets the memory of a `single` vector as raw bytes. My script builds a test packet with values I'd recognise (25 °C, 50 %RH and so on), turns it into a 24-byte vector, and compares it with the `tx_bytes` signal I logged from the Simulink subsystem.

{% include figure.liquid path="assets/img/blog/simulink-esp32-binary-serial-protocol/matlab-isequal-tx-bytes.png" class="img-fluid rounded z-depth-1" zoomable=true caption="The expected 24 bytes for the test packet, and isequal returning 1 against what the TX_To_ESP32 subsystem produced." %}

The comparison returned 1. What I liked about this screenshot is that you can read the floats in it once you know the layout. `0 0 200 65` is 25.0, `0 0 72 66` is 50.0 and `0 0 128 63` at the end is 1.0. The value 0.3 shows up as `154 153 153 62`, which looks messy because 0.3 can't be represented exactly as a float, so you get the closest approximation instead.

For the other direction, a second script prints a 32-byte `EspToPc` packet that I pasted into a Constant block feeding `RX_From_ESP32`. The Scope showed the original values coming back out (25, 50, 27, 45 and the 0/1 flags).

{% include figure.liquid path="assets/img/blog/simulink-esp32-binary-serial-protocol/rx-unpack-scope.png" class="img-fluid rounded z-depth-1 d-block mx-auto" max-width="420px" zoomable=true caption="RX test without hardware. A constant 32-byte packet goes into RX_From_ESP32 and the unpacked values land where they should." %}

This didn't mean nothing could go wrong on the hardware, but it did mean that if something broke later, I could rule out the packing.

## First contact with the real board

For the first test with the ESP32, the firmware sent a fake temperature that went up by 1 °C every second from 20 to 40 °C and then wrapped around, and in Simulink I watched `T_real` climb on a Scope. At this stage I was also printing debug text with `Serial.print`, including the struct sizes at boot, which came out as 24 and 32 like they should.

{% include figure.liquid path="assets/img/blog/simulink-esp32-binary-serial-protocol/serial-monitor-sizeof-ramp.png" class="img-fluid rounded z-depth-1" zoomable=true caption="Serial Monitor during the fake ramp test, with the struct sizes printed at boot. The boot message is already a bit mangled on the first lines." %}

Mixing those prints with the binary stream caused two problems. In the Arduino Serial Monitor, the raw struct bytes showed up as random characters in between my text, so the output looked corrupted even when it wasn't. And while the Serial Monitor was open it kept the port busy, so Simulink couldn't open it. I ended up closing the monitor before every Simulink run and eventually commenting out all the debug prints, since Simulink would otherwise try to read that text as part of a struct.

The test for the other direction used a Step block that changed `u_fan_sim` from 0 to 1 at 10 seconds. With Simulation Pacing at 1x, ten seconds of simulation took about ten real seconds, and the motor and the LED on the PWM pin came on right when the step happened.

{% include figure.liquid path="assets/img/blog/simulink-esp32-binary-serial-protocol/motor-led-step-test.jpg" class="img-fluid rounded z-depth-1 d-block mx-auto" max-width="380px" zoomable=true caption="Step test from Simulink. Once u_fan_sim goes to 1, the firmware sets the PWM to 100% and the LED on the motor driver lights up." %}

## One second was too slow

My first **FreeRTOS** version sent the `EspToPc` struct once per second. That was fine for debugging, but once the real potentiometers were connected it felt laggy. I would turn a knob and the change would show up in Simulink late, or I'd miss it on the Scope.

In the next version I dropped the send period to 100 ms. The DHT22 can't be read that fast (it needs about two seconds between measurements, otherwise you start getting `NaN`), so I gave the sensor its own 2-second timer and let the task keep sending the latest values every 100 ms. The setpoints and buttons now update quickly while temperature and humidity refresh at the rate the sensor can handle.

The final firmware runs three tasks, one for sending, one for receiving and one for the I2C LCD. The shared structs are protected with ESP32 critical sections (`portENTER_CRITICAL` with a `portMUX`), so a task never sends a struct that another task is halfway through updating.

To check the whole loop with real data, I blew hot air on the DHT22 with a hair dryer while Simulink was running.

{% include figure.liquid path="assets/img/blog/simulink-esp32-binary-serial-protocol/real-sensor-scope-hair-dryer.png" class="img-fluid rounded z-depth-1" zoomable=true caption="Real sensor data in Simulink. Around 34 s the hair dryer goes on, T_real (yellow) climbs from about 23 to 48 °C and humidity (blue) drops from about 54% to 20%. The steps in T_set and RH_set are me turning the potentiometers." %}

## What this taught me

Before this project, a protocol was something I had read about. Building this one, even a very simple one, made me realise how much is hiding behind the word. Analog readings have to be turned into numbers and arranged in a structure, and then that structure has to become bytes that both ends read the same way. It also changed how I look at protocols like I2C, which the LCD on this same board uses. They're solving the same problem with a lot more care.

## What I would change

The protocol has no header, no terminator and no checksum. The ESP32 just counts bytes, so if one byte ever got lost, every packet after it would be read shifted by one and the fields would land in the wrong place. I never tested that case, and during my tests I didn't see packets go missing, but I wouldn't trust it outside a desk setup. If I did it again I would add some byte error protection, probably a start byte so the receiver can resync and a checksum at the end so it can throw away a corrupted packet.
