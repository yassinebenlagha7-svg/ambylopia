# Research basis, methods and evaluation plan

This document is intended for a university engineering project and a TÜBİTAK
2209 application. It separates what the literature supports, what AmblyPlay
implements, and what is still untested.

## 1. Motivation

Amblyopia is a developmental disorder of spatial vision that arises from
abnormal binocular experience in early childhood (unequal refractive error,
strabismus or deprivation). Standard care is optical correction followed by
patching or atropine penalisation of the fellow eye. Adherence to patching is
often poor, and patching treats a binocular disorder monocularly.

Dichoptic ("binocular") treatment shows different images to each eye. Elements
seen by the fellow eye are shown at reduced contrast, so the amblyopic eye must
contribute and the two eyes must combine information. Hess, Mansouri and
Thompson (2010) proposed reducing suppression in this way. Li et al. (2013)
reported that dichoptic training produced greater gains than monocular training
in adults, including in stereopsis.

## 2. What the evidence does and does not show

- A small randomised trial (Kelly et al., 2016; 28 children) found a
  contrast-rebalanced binocular iPad game more effective than patching at the
  2-week visit.
- A large multicentre PEDIG trial (Holmes et al., 2016; 385 children aged 5–12)
  found the binocular iPad game **not as good as** 2 hours of daily patching at
  16 weeks. Mean amblyopic-eye improvement was 1.05 vs 1.35 lines. Adherence was
  low: only 22% of children with log data completed more than 75% of the
  prescribed play.
- A companion PEDIG trial in children aged 13–16 also did not find the game
  better than patching.

**Consequences for this project:**

1. AmblyPlay makes no claim of efficacy.
2. Engagement and adherence are the most important engineering targets, because
   low adherence was a central limitation in the largest trial.
3. Anything that resembles clinical use needs clinician oversight and a proper
   trial.

## 3. Methods implemented

| Component | Method | Status |
|---|---|---|
| Dichoptic presentation | Anaglyph red/cyan. Each object differs from a shared background only in one channel, so it is invisible through the other filter. | Engineering implementation. Crosstalk depends on display and glasses, so there is a per-child calibration gain (glasses check). |
| Fellow-eye contrast adaptation | After each round with at least 8 attempts: +0.10 if accuracy ≥ 80%, −0.05 if < 50%, bounded 0.1–1.0, start 0.3. Each change is stored with its reason. | **Engineering default, not a validated protocol.** It follows the contrast-rebalancing principle in §1–2, but the parameters are not taken from a published prescription. |
| Game pace | Based on the last ≤ 5 rounds: level +1 if there are ≥ 3 rounds and their pooled accuracy is ≥ 80%, −1 if pooled accuracy is < 45%, bounded 1–5. | Engineering default. |
| Glow Finder threshold | Transformed up-down staircase, 2-down/1-up, which converges near 70.7% correct (Levitt, 1971). Reports the faintest target contrast found in-game. | A game metric on an uncalibrated display. It is **not** a contrast-sensitivity measurement. |
| Spatial heatmap | Hits and misses on a 4×3 screen grid. | Describes game play only, not visual fields. |
| Viewing distance | Iris width in pixels, a focal length estimated from an assumed 60° horizontal field of view, and an assumed iris diameter of 11.7 mm (a common population average). MediaPipe Iris reported under 10% depth error using iris size (Google Research, 2020), but that used a calibrated focal length. | **Approximate.** Real cameras differ in field of view; see roadmap for card-based calibration. |
| Engagement | Share of time a face was visible, share of time at ≥ 35 cm, auto-pauses after 3 s away. | Aggregates only, on-device, opt-in. Not attention measurement. |

## 4. Privacy by design

- Accounts and data are synthetic. There is no free-text child information, no
  date of birth and no e-mail address.
- Camera frames are processed in browser memory by MediaPipe (WebAssembly,
  self-hosted). They never leave the device and are never stored. Only per-round
  aggregates are sent, and only when a parent has enabled camera features. The
  server rejects engagement data otherwise.
- PostgreSQL row-level security isolates families at the database level. Export
  and irreversible erasure are available to parents.

## 5. Limitations

- Not a medical device. No clinical validation. Results are game performance.
- Anaglyph separation depends on the monitor and the filters. The glasses check
  reduces this dependence but does not remove it.
- Displays are not luminance-calibrated, so contrast values are relative values
  on the device.
- Distance estimates assume an average iris and an assumed field of view.
- Accuracy is computed from client-reported counts, so it is not tamper-proof.
- The daily limit uses UTC days.

## 6. Proposed evaluation (for a supervised study)

These are hypotheses to test. They are not results.

1. **Technical validation (no participants).**
   - Measure red/cyan crosstalk with a photometer on 3+ displays and common
     glasses, before and after calibration.
   - Compare monitor distance estimates with a tape measure at 30/40/50/60 cm
     across webcams. Report bias and limits of agreement.
2. **Usability and feasibility study** with ethics committee approval and
   parental consent, adults first and then children under clinician
   supervision.
   - System Usability Scale.
   - Adherence: minutes played vs minutes planned.
   - Session completion rate, and the share of play time with face presence.
   - Comfort and adverse-effect questionnaire (diplopia, headache).
3. **Clinical outcomes** such as visual acuity (logMAR) or stereoacuity require
   a clinical partner, a registered protocol and a sample-size calculation. The
   PEDIG trials above are the reference designs.

Pre-specify the primary outcome, report all participants (CONSORT), and publish
the adaptation parameters with the results.

## 7. References

All entries were checked against publisher or indexing records in December 2026.

1. Hess RF, Mansouri B, Thompson B. A new binocular approach to the treatment of
   amblyopia in adults well beyond the critical period of visual development.
   *Restorative Neurology and Neuroscience*. 2010;28(6):793–802.
2. Li J, Thompson B, Deng D, Chan LYL, Yu M, Hess RF. Dichoptic training enables
   the adult amblyopic brain to learn. *Current Biology*. 2013;23(8):R308–R309.
   doi:10.1016/j.cub.2013.01.059
3. Kelly KR, Jost RM, Dao L, Beauchamp CL, Leffler JN, Birch EE. Binocular iPad
   game vs patching for treatment of amblyopia in children: a randomized
   clinical trial. *JAMA Ophthalmology*. 2016 (December).
4. Holmes JM, et al.; Pediatric Eye Disease Investigator Group. Effect of a
   binocular iPad game vs part-time patching in children aged 5 to 12 years with
   amblyopia: a randomized clinical trial. *JAMA Ophthalmology*. 2016 (December).
5. Pediatric Eye Disease Investigator Group. A randomized trial of a binocular
   iPad game versus part-time patching in children aged 13 to 16 years with
   amblyopia. PubMed 29196184.
6. Levitt H. Transformed up-down methods in psychoacoustics. *Journal of the
   Acoustical Society of America*. 1971;49(2):467–477.
7. Google Research. MediaPipe Iris: real-time iris tracking & depth estimation.
   Blog post, August 2020.
   https://research.google/blog/mediapipe-iris-real-time-iris-tracking-depth-estimation/
8. Papoutsaki A, Sangkloy P, Laskey J, Daskalova N, Huang J, Hays J. WebGazer:
   scalable webcam eye tracking using user interactions. *Proceedings of IJCAI*.
   2016:3839–3845. (Evaluated; not used. See THIRD_PARTY_NOTICES.md.)
