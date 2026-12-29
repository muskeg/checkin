# Qualitative validation protocol — Phases H, G and I

## Exit criteria

- 95% of simple QSOs are completed from the quick form.
- The callsign, save action and latest result are jointly visible at
  390 x 844.
- A simple touch path takes at most three gestures; keyboard logging takes at
  most three actions after the form opens.
- Median time for 20 consecutive entries does not regress.
- First-time participants identify mode, time basis and latest saved result.
- No critical issue is reproduced by more than one assistive technology.
- 200% zoom and 400% reflow introduce no horizontal page scrolling.

## Scenario matrix

Run every scenario on desktop Chromium and a narrow touch viewport. Repeat the
screen-reader paths with VoiceOver/Safari, NVDA/Firefox and TalkBack/Chrome.

1. First contact, local time.
2. Twenty consecutive Net check-ins, without reopening optional details.
3. Five hundred mixed contacts, including partial operator data.
4. Active, paused and resumed Net sessions.
5. ISED unavailable while saving and searching.
6. Leaflet or map tiles unavailable.
7. Server validation and transport errors.
8. Correct a saved QSO, then locate it from Directory and Map.

Record start/end time, gestures, mistakes, spoken output, horizontal overflow,
and whether the participant could continue without facilitator help.

## Participant questions

Ask five participants to complete the tasks without explanation and answer:

1. Where do you start a contact?
2. How do you correct a saved contact?
3. Which time zone is being entered and exported?
4. How do you find the same operator again?

Score each task as independent success, success with one prompt, or failure.
Collect one quote about the densest and least ambiguous surface.

## Automated evidence

- Unit and map suites cover 0/20/500-record data behavior at domain level.
- Playwright covers keyboard, touch, contrast, slow services and 320 px reflow.
- Performance records separate `server`, `ised`, `map` and `ui` operations.
- The demo fixture is generated with `npm run demo:data`; it includes 500
  records, partial data, and an active Net.

Manual assistive-technology sign-off and five participant results remain human
research activities. They must be attached to this document before a release is
declared qualitatively complete.
