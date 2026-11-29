# Voiceover

Script for the walkthrough film (about 32 seconds of speech). Every number in it comes from the experiment results.

## Script (ElevenLabs `eleven_v4` or `eleven_v3`)

```
[confident] At 7 PM, delivery riders are swamped. At 3 PM, they sit idle. Can price alone move the rush? [pause] Meet Slotwise — a delivery-slot pricing experiment. One Flagsmith flag splits shoppers: a flat ₹30 on every slot, or ₹15 when riders are free and ₹40 at peak. Every pick and every order is tracked as an event. We ran 820 simulated shoppers through it. [pause] Off-peak orders jumped 83%. But the guardrail — orders placed — hasn't cleared yet. So the call is: keep testing. [pause] Slotwise. Flatten the 7 PM rush.
```

## Script (older models, e.g. `eleven_multilingual_v2`: no tags, amounts in words)

```
At seven PM, delivery riders are swamped. At three PM, they sit idle. Can price alone move the rush? <break time="0.5s" /> Meet Slotwise — a delivery-slot pricing experiment. One Flagsmith flag splits shoppers: a flat thirty rupees on every slot, or fifteen rupees when riders are free, and forty at peak. Every pick and every order is tracked as an event. We ran eight hundred and twenty simulated shoppers through it. <break time="0.5s" /> Off-peak orders jumped eighty-three percent. But the guardrail — orders placed — hasn't cleared yet. So the call is: keep testing. <break time="0.6s" /> Slotwise. Flatten the seven PM rush.
```

Suggested voices: "Roland – B2B SaaS Product & GTM Demo" (Indian English, made for tech demos) or "Jonathan – Warm Executive Narrator".

## Adding it to the film

1. Generate the voiceover in ElevenLabs and download it as MP3.
2. Save it as `video/vo.mp3`.
3. Run:

```bash
npm run video:voice
```

That re-times every scene to the voice (`video/retime.mjs`), re-renders the frames, rebuilds the sound design on the new cue times and mixes the voice in with the music ducked underneath. The result is `video/out/slotwise-walkthrough.mp4`.
