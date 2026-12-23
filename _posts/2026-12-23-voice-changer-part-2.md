---
layout: post
title: "Finishing the voice changer: 20x fewer multiplications, and still slower"
date: 2026-12-23 00:30:00 +0100
description: How the voice changer I worked on in MATLAB works inside. Polyphase resampling, FIR low-pass filter design and WSOLA, how we checked it against upfirdn, and why 20 times fewer multiplications still ran slower.
tags: dsp matlab audio resampling signal-processing
categories: engineering
giscus_comments: false
related_posts: false
series: voice-changer
part: 2
toc:
  beginning: true
---

## Slowed, sped up and everything in between

On TikTok, Reels and YouTube Shorts I kept hearing the same song at different speeds. There's the original, the slowed version, the super slowed one, the sped up one and the super sped up one. Each version carries a different mood, and creators pick the one that fits the emotion the video is going for.

Here are two examples: [a sped up "Play Date"](https://www.youtube.com/shorts/weMBSgJZq80) and [an ultra slowed "NO BATIDÃO"](https://www.youtube.com/shorts/K7z2Y8oetDs).

The pitch changes along with the speed. The sped up version has a higher voice and the slowed one a lower voice, like a record spinning at the wrong speed.

## The trick is three blocks

For my applied DSP course, I worked on a voice changer, and that's where I found out what sits behind all those versions. It's a sample rate converter: an interpolator, a low-pass filter and a decimator, one after the other.

The interpolator puts $$I - 1$$ zeros between every pair of samples. The signal now has $$I$$ times more samples, but the zeros also create extra copies of its spectrum, called images.

The low-pass filter keeps the original band and removes the images, which in time means filling the zeros with values that follow the waveform. Its gain is $$I$$, to make up for the zeros. Its cutoff is the stricter of $$\pi/I$$ and $$\pi/D$$, so it also clears out anything that would cause aliasing in the next step.

The decimator keeps one of every $$D$$ samples and throws the rest away.

<style>
  .vc-fig img {
    display: block;
    width: 100%;
    max-width: 760px;
    height: auto;
    margin: 0 auto;
  }
  @media (max-width: 600px) {
    .vc-fig img {
      max-width: 380px;
    }
  }
</style>

<figure class="vc-fig">
  <picture>
    <source media="(max-width: 600px)" srcset="{{ '/assets/img/blog/voice-changer-2/fig1_blocks_mobile.svg' | relative_url }}">
    <img src="{{ '/assets/img/blog/voice-changer-2/fig1_blocks.svg' | relative_url }}" alt="Block diagram: x[n] at 48 kHz goes through the interpolator by 4, the low-pass filter at 192 kHz and the decimator by 5, and comes out as y[m] at 38.4 kHz" loading="lazy">
  </picture>
  <figcaption class="caption"><em>Figure 1. The converter for \(I/D = 4/5\), with the sample rate at each point. The output comes out at 38.4 kHz, and playing it at 48 kHz is what raises the pitch.</em></figcaption>
</figure>

To see what each block does, here is a short test tone, 12 samples per period, going through them one at a time with $$I = 4$$ and $$D = 5$$.

<figure class="vc-fig">
  <picture>
    <source media="(max-width: 600px)" srcset="{{ '/assets/img/blog/voice-changer-2/fig2_upsample_mobile.svg' | relative_url }}">
    <img src="{{ '/assets/img/blog/voice-changer-2/fig2_upsample.svg' | relative_url }}" alt="Interpolation by 4: the 24 samples of x[n], then v[l] with three zeros between samples" loading="lazy">
  </picture>
  <figcaption class="caption"><em>Figure 2. The interpolator puts three zeros between samples. Same tone, four times as many samples.</em></figcaption>
</figure>

<figure class="vc-fig">
  <picture>
    <source media="(max-width: 600px)" srcset="{{ '/assets/img/blog/voice-changer-2/fig3_lowpass_mobile.svg' | relative_url }}">
    <img src="{{ '/assets/img/blog/voice-changer-2/fig3_lowpass.svg' | relative_url }}" alt="The low-pass filter turns v[l], full of zeros, into the smooth 96-sample tone w[l]" loading="lazy">
  </picture>
  <figcaption class="caption"><em>Figure 3. The low-pass filter (cutoff \(\pi/5\), gain 4) fills the zeros in. The filter delay is removed so both plots line up.</em></figcaption>
</figure>

<figure class="vc-fig">
  <picture>
    <source media="(max-width: 600px)" srcset="{{ '/assets/img/blog/voice-changer-2/fig4_downsample_mobile.svg' | relative_url }}">
    <img src="{{ '/assets/img/blog/voice-changer-2/fig4_downsample.svg' | relative_url }}" alt="Decimation by 5: every fifth sample of w[l] is highlighted, and those 20 samples form y[m]" loading="lazy">
  </picture>
  <figcaption class="caption"><em>Figure 4. The decimator keeps one of every five samples. 96 samples become 20.</em></figcaption>
</figure>

## Original vs output

After the three blocks the signal has $$I/D$$ times as many samples, so 24 samples became 20. Now play both at the same 48 kHz. The two periods that took 24 samples now take 20, so they last 0.42 ms instead of 0.5 ms. A 4 kHz tone came out at 5 kHz. Every frequency goes up by $$D/I = 1.25$$ and everything plays 1.25 times faster. That's the sped up version.

<figure class="vc-fig">
  <picture>
    <source media="(max-width: 600px)" srcset="{{ '/assets/img/blog/voice-changer-2/fig5_chain_mobile.svg' | relative_url }}">
    <img src="{{ '/assets/img/blog/voice-changer-2/fig5_chain.svg' | relative_url }}" alt="The original 4 kHz tone and the 5 kHz output, which ends sooner, both played at 48 kHz" loading="lazy">
  </picture>
  <figcaption class="caption"><em>Figure 5. The original tone and the output after all three blocks, both played at 48 kHz.</em></figcaption>
</figure>

Change $$I$$ and $$D$$ and you get the whole family:

| Version       | $$I/D$$ | Pitch                      | Length |
| ------------- | ------- | -------------------------- | ------ |
| Super slowed  | 3/2     | ×0.67 (about −7 semitones) | ×1.5   |
| Slowed        | 5/4     | ×0.8                       | ×1.25  |
| Original      | 1       | ×1                         | ×1     |
| Sped up       | 4/5     | ×1.25                      | ×0.8   |
| Super sped up | 2/3     | ×1.5 (about +7 semitones)  | ×0.67  |

These are the factors our app uses for ±4 and ±7 semitones. Real edits online use whatever ratio the creator likes.

## Keeping the original length with WSOLA

The length changes with $$I/D$$ too. With 4/5 a 5 s clip lasts 4 s, and with 5/4 it lasts 6.25 s. That's fine for a meme, but sometimes you want the new pitch at the original length.

<div class="vc-demo" data-wsola="0"></div>

That's what **WSOLA** (waveform similarity overlap-add) is for. It cuts the signal into short frames, 20 ms each with a Hann window, overlapping by half. To make the signal longer or shorter, it reads those frames at a different pace than it writes them back. The frames themselves aren't resampled, so the pitch stays where it is and only the duration changes. The tricky part is the joins. Before adding each frame, WSOLA slides it within about ±5 ms and picks the position where its waveform best matches what's already there, using cross-correlation. That keeps the cycles lined up across the joins.

In the app the two steps work together. Resampling sets the pitch, then WSOLA changes the speed of the result by

$$
r = v \, \frac{I}{D}
$$

to land on the speed $$v$$ you asked for, so the length is divided by $$r$$. An octave up ($$I/D = 1/2$$) at normal speed needs $$r = 0.5$$, so WSOLA doubles the length back to where it started.

<div class="vc-demo" data-wsola="1"></div>

## Designing the filter and the resampler

### One filter, two jobs

Both the interpolator and the decimator need a low-pass filter. After the zeros go in, the images sit above $$\pi/I$$, so the interpolator needs a cutoff of $$\pi/I$$. Before keeping one of every $$D$$ samples, anything above $$\pi/D$$ would fold back as aliasing, so the decimator needs $$\pi/D$$. Since both filters run at the same high rate, one filter does both jobs, with a gain of $$I$$ and the stricter cutoff:

$$
\omega_c = \min\left(\frac{\pi}{I}, \frac{\pi}{D}\right)
$$

For 4/5 and 5/4 the cutoff is $$\pi/5$$ in both cases, but for different reasons. With 4/5 the decimator sets it: $$\pi/5$$ at 192 kHz is 19.2 kHz. With 5/4 the interpolator sets it: $$\pi/5$$ at 240 kHz is 24 kHz.

### Picking the filter order

We designed the **FIR low-pass filter** in **MATLAB** with `fir1` and a Hamming window. With a fixed window, the order $$N$$ sets the width of the transition band, and the window sets the attenuation, around 53 dB for Hamming. So the open question was $$N$$.

<figure class="vc-fig">
  <picture>
    <source media="(max-width: 600px)" srcset="{{ '/assets/img/blog/voice-changer-2/fig6_window_mobile.svg' | relative_url }}">
    <img src="{{ '/assets/img/blog/voice-changer-2/fig6_window.svg' | relative_url }}" alt="Sketch of a low-pass filter with its passband, transition band and stopband. The order sets the transition width and the window sets the stopband level" loading="lazy">
  </picture>
  <figcaption class="caption"><em>Figure 6. What the order and the window control. This is a sketch, not to scale.</em></figcaption>
</figure>

To choose it we built two stress tests. With 4/5, a 21 kHz tone sits above the new Nyquist frequency and should fold down to $$38.4 - 21 = 17.4$$ kHz. With 5/4, a 20 kHz tone leaves an image at $$48 - 20 = 28$$ kHz. Then we measured how far below the input each unwanted tone ended up.

| $$I/D$$ | N   | Transition (Hz) | Spur rejection (dB) | Delay (ms) |
| ------- | --- | --------------- | ------------------- | ---------- |
| 4/5     | 50  | 7274            | 11.9                | 0.130      |
| 4/5     | 200 | 1813            | 55.4                | 0.521      |
| 4/5     | 800 | 454             | 90.1                | 2.083      |
| 5/4     | 50  | 9093            | 18.3                | 0.104      |
| 5/4     | 200 | 2267            | 68.6                | 0.417      |
| 5/4     | 800 | 568             | 71.0                | 1.667      |

With $$N = 50$$ the 21 kHz tone lands right in the transition band and only drops 11.9 dB. Each time $$N$$ goes up four times, the transition shrinks to about a quarter, while the sidelobe attenuation barely moves (52 to 54 dB). We kept $$N = 200$$. It clears 55 dB in both tests for about a quarter of the cost of $$N = 800$$.

<figure class="vc-fig">
  <picture>
    <source media="(max-width: 600px)" srcset="{{ '/assets/img/blog/voice-changer-2/fig7_filter_mobile.svg' | relative_url }}">
    <img src="{{ '/assets/img/blog/voice-changer-2/fig7_filter.svg' | relative_url }}" alt="Gain of the low-pass filter against frequency for N = 50, 200 and 800. The higher the order, the steeper the drop after the 19.2 kHz cutoff" loading="lazy">
  </picture>
  <figcaption class="caption"><em>Figure 7. The filter for \(I/D = 4/5\) with the three orders, scaled to 0 dB. The dashed line is the 21 kHz test tone.</em></figcaption>
</figure>

### Only computing the samples you keep

The direct form wastes work in two ways. It filters everything at the high rate, where most of the products are multiplications by the zeros we just inserted. Then the decimator throws away $$D - 1$$ of every $$D$$ results.

The **polyphase** structure skips both. Each output is $$y[m] = w[mD]$$, and only the filter taps that land on real samples matter. If you write $$mD = qI + i$$, with $$i$$ between 0 and $$I - 1$$, output $$m$$ only uses the taps $$h[i]$$, $$h[I + i]$$, $$h[2I + i]$$ and so on, applied to the original samples $$x[q]$$, $$x[q - 1]$$, $$x[q - 2]$$:

$$
y[m] = \sum_{n} h[nI + i]\, x[q - n]
$$

with

$$
q = \left\lfloor \frac{mD}{I} \right\rfloor, \qquad i = mD \bmod I
$$

Each set of taps $$h[nI + i]$$ is one polyphase branch. With 4/5, the first five outputs use $$(q, i) = (0, 0)$$, $$(1, 1)$$, $$(2, 2)$$, $$(3, 3)$$ and $$(5, 0)$$. The branches rotate and the pattern repeats every four outputs. Each output costs about

$$
\frac{N + 1}{I} = \frac{201}{4} \approx 50
$$

multiplications. The direct form spends 201 on every sample at the high rate, and it needs $$D = 5$$ of those per output.

### 20x fewer multiplications, and still slower

On paper that cuts the work by a factor of $$I \cdot D$$, which is 20 for both 4/5 and 5/4. For 4/5 that's 38.6 million multiplications per second down to 1.93 million.

Then we timed it. On 2 s of signal, the direct form with MATLAB's `filter` took about 2.2 ms. Our polyphase loop took between 93 and 123 ms. So it did 20 times less arithmetic and was still roughly 40 to 55 times slower.

The reason is that `filter` is an optimized built-in, while our version was a MATLAB loop going sample by sample. Counting multiplications wasn't enough to predict which one would be faster.

The loop also hurt the app. With 56 s of audio at 48 kHz it took several seconds to react to the pitch knob, so we rewrote it to group all the outputs that share the same branch and compute them with vector operations. On 2 s of noise it went from 91.0 to 11.9 ms for 4/5 and from 135.6 to 12.7 ms for 5/4. In that same test `filter` still took 2.0 and 2.3 ms, so the built-in was still faster.

### How we knew it was right

Since we wrote the resampler by hand, we ran three implementations on the same input and the same filter: our polyphase code, the direct form (upsample, filter, downsample) and MATLAB's `upfirdn`. The input was 2 s of a 440 Hz tone and 2 s of white noise at 48 kHz.

The largest difference between our output and the other two was between $$2.78 \times 10^{-16}$$ and $$6.66 \times 10^{-16}$$, which is double precision rounding. Against `upfirdn` the SNR came out between 312 and 313 dB. That number tells you how closely the two algorithms agree and nothing about audio quality. We used `upfirdn` and not `resample` because `upfirdn` takes our own filter, while `resample` designs its own and compensates the delay.

The pitch checked out too. With a zero padded FFT, the 440 Hz tone came out at 550.00 Hz with 4/5 and 352.02 Hz with 5/4, both within 0.1 cents of the theory.

### Semitones as fractions

The app has a knob in semitones. To go up $$s$$ semitones the pitch has to multiply by $$2^{s/12}$$, which is irrational, so the app picks a fraction $$D/I$$ close to it. The error in cents is

$$
e = 1200 \log_2\left(\frac{D}{I}\right) - 100\,s
$$

and every step stays under 16 cents.

| Shift | $$I/D$$ | Pitch factor | Error (cents) |
| ----- | ------- | ------------ | ------------- |
| +1    | 17/18   | 1.0588       | −1.0          |
| +4    | 4/5     | 1.2500       | −13.7         |
| +7    | 2/3     | 1.5000       | +2.0          |
| +8    | 5/8     | 1.6000       | +13.7         |
| +12   | 1/2     | 2.0000       | 0.0           |

{% include figure.liquid loading="lazy" path="assets/img/blog/voice-changer-2/app-plus-8-semitones.png" class="img-fluid rounded z-depth-1" zoomable=true alt="The MATLAB app with the pitch knob at +8 semitones, the speed slider at 1.88 and spectrograms of the original and processed audio" caption="<em>Figure 8. The app at +8 semitones. It uses \(I/D = 5/8\), 13.7 cents above the exact pitch, with the speed set separately to ×1.88.</em>" %}

The −13.7 for +4 shows up on the app's screen too. The knob says +4 semitones, but 4/5 raises the pitch by 1.25, which is about 3.86 semitones. A true major third would be 1.2599. We kept 4/5 because it was the ratio the project was built around. For +1, 15/16 is off by +11.7 cents and 17/18 by only −1.0, so 17/18 won.

The filter scales with the fraction. The cutoff and the order are

$$
\omega_c = \frac{\pi}{\max(I, D)}, \qquad N = 40 \max(I, D)
$$

which keeps the relative transition width the same as $$N = 200$$ had for 4/5. So +1 needs $$N = 720$$, while the octave only needs $$N = 80$$.

### WSOLA at 44.1 kHz, and half a sample

At 48 kHz, a 20 ms frame is 960 samples, the hop is 480 and the search margin is 240. At 44.1 kHz the hop is 441 samples, so half of it is 220.5, and you can't search half a sample. The margin is rounded down to 220, while the analysis hop keeps its fractional part until each frame position is computed. After that fix, the 48 kHz outputs stayed identical sample by sample.

To check it we ran a 440 Hz tone through nine values of $$r$$ between 0.25 and 4, at both 44.1 and 48 kHz. The peak frequency never moved more than 0.186 Hz. In the app, a 5 s clip raised a full octave comes out at 880.001 Hz (44.1 kHz) and 880.005 Hz (48 kHz), and lasts 10 s at ×0.5, 5 s at ×1, 4 s at ×1.25 and 2.5 s at ×2.

## What the project taught me

The clearest lesson came from a measurement that was wrong. When we compared the filter orders, the stopband attenuation always came out at 40 dB. It looked reasonable until we checked it against the 53 dB or so that a Hamming window should give. We were measuring from the point where the response crosses −40 dB, so that's the value we always got back. Now the measurement starts after the first null of the stopband, and that's where the 52 to 54 dB in this post come from.

The code ran without errors and the number was believable, but the criterion behind it was wrong. I came out of the project convinced that I have to understand every design decision before I trust the result.

## What I would change

Resampling moves the formants along with the pitch. Those are the resonances that give each voice its timbre, and moving them is what makes the result sound like a cartoon. That's fine for an effect, but not if you want the speaker to still sound like themselves. I'd like to keep them in place with a phase vocoder or linear prediction (LPC).

I'd also process the audio in blocks, close to real time, keeping the filter state from one block to the next. Right now the app works on the whole recording at once.

The last one is converting in several stages for fractions like 17/18 and 9/17. The app does them in a single step, and that's why +1 needs such a long filter. I haven't tried any of these yet.

## The same trick in radios

Radios change the sample rate too, so I read up on where they do it. The [PlutoSDR](https://wiki.analog.com/university/tools/pluto) is a small software defined radio based on the AD9363. Analog Devices describes the receive path of that chip family as an analog-to-digital converter followed by [four stages of digital decimating filters](https://analogdevicesinc.github.io/system-level/solutions/reference-designs/fmcomms2/common/ad9361_ad9363_ad9364_general_description/), which bring the signal down to the output rate.

Satellites need it as well. I read that one orbiting at 600 km can shift the frequency of its signal by [up to 24 parts per million](https://arxiv.org/abs/2108.07757) because of Doppler. The signal is also stretched or squeezed in time by that same proportion, like a very small change of sample rate.

The polyphase idea shows up on board too. [Slides from ESA, Airbus and the University of Westminster](https://indico.esa.int/event/445/contributions/8484/attachments/5520/9409/EDHPC_A_Practical_Framework_to_Specify_the_Prototype_Filter_for_the_Analysis_of_Frequency_Stacked_Sub_bands.pdf) describe satellite processors that split a band into channels with a filter bank made of polyphase filters and a discrete Fourier transform.

<script src="{{ '/assets/js/voice-changer-demo.js' | relative_url }}"></script>
