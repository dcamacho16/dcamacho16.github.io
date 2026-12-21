---
layout: post
title: "Changing my voice by changing the sample rate (I/D = 4/5)"
date: 2026-12-20 18:00:00 +0100
description: A quick look at a voice changer a classmate and I built in MATLAB for an applied DSP course. Polyphase resampling shifts the pitch, and WSOLA pulls pitch and speed apart.
tags: dsp matlab audio resampling signal-processing
categories: engineering
giscus_comments: false
related_posts: false
series: voice-changer
part: 1
thumbnail: assets/img/blog/voice-changer-resampling/app-spectrograms-4-5.png
---

It's been a while since I got this site up and running, so here's a quick look at what has been keeping me busy lately. This semester I'm taking an applied digital signal processing (DSP) course, and for the final project a classmate and I built a voice changer in **MATLAB**. We present it on Tuesday, so this is the short version. The full write-up comes after.

The whole thing runs on resampling. You take a recording, change how many samples it has by a ratio I/D, and then play it back at the original sample rate. With 4/5 you end up with fewer samples, so the voice comes out higher. With 5/4 you end up with more, so it comes out lower.

We wrote our own **polyphase resampler** for this instead of calling a built-in function, along with the **FIR lowpass filter** that keeps aliasing and spectral images out of the result.

This is the part that got me curious. Done this way, pitch and speed are stuck together. Raising the pitch by a factor of 1.25 also makes everything play 1.25 times faster, so a 5 second clip shrinks to 4 seconds. Going the other way stretches it to 6.25 seconds. It's the same thing that happens when a record spins at the wrong speed.

So we added a second step to pull them apart, a technique called **WSOLA** (waveform similarity overlap-add). It cuts the signal into short overlapping frames of about 20 ms and slides each one slightly until it lines up with the one before it, then adds them back together. That changes the duration without touching the pitch. In the app you can push a voice up a full octave and then bring the speed back to normal.

{% include figure.liquid loading="eager" path="assets/img/blog/voice-changer-resampling/app-spectrograms-4-5.png" class="img-fluid rounded z-depth-1" zoomable=true caption="The app with I/D = 4/5. Original recording on top, processed one below: the harmonics move up and the 5 second clip now ends at 4 seconds." %}

The app lets you record a few seconds of your voice or load a WAV file, choose the shift in semitones with a knob, set the speed on its own, and compare the original and processed signals on spectrograms.

After the presentation I'll write a second post with the details: how we checked our resampler against MATLAB's own, what the project taught me, and what I would do differently.
