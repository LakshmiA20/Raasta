# UI/UX specification

## UX objective

Make a paperwork task feel understandable and manageable. The interface should feel calm, human, and reassuring rather than bureaucratic. Voice is the primary path; text supports comprehension, accessibility, and fallback.

## Design principles

- One obvious next action.
- The dashboard accepts a natural-language request by voice or typed fallback and does not show a fixed procedure before the user asks for it.
- Progressive disclosure instead of showing the entire procedure at once.
- One current step is prominent; upcoming details remain available through the roadmap.
- Every voice state is visible in text and visually distinct.
- Confirmation is required before ambiguous or consequential checklist changes.
- Never ask for sensitive credentials.
- Touch targets and readable type work on small screens first.

## Core screen model

```mermaid
flowchart LR
  Dashboard -->|speak task| VoiceState[Listening / processing]
  VoiceState -->|recognized| Workspace[Journey workspace]
  VoiceState -->|needs context| Clarification[Clarification]
  Workspace -->|Steps to Follow| Roadmap[Roadmap overlay]
  Workspace -->|ask anything| VoiceState
  Workspace -->|history| History[History page]
  History -->|reopen| Workspace
```

## Dashboard

Required content:

- Headline: “What do you want to get done today?”
- Supporting copy: “Tell me in your own words. We'll figure it out together.”
- One large microphone control, approximately 100–120px on mobile.
- Small History navigation affordance.
- No long list of journey cards or competing primary actions.
- A valid task-generation result opens a workspace directly, showing the generated title, description, category, suggested checkpoints, and their independent completion states; generated guidance is visibly labeled illustrative.
- Ambiguous requests show one focused clarification question instead of a guessed task.

The microphone must expose its current state and provide stop/cancel behavior once active. A typed fallback may appear only when speech is unsupported, denied, or explicitly selected.

## Journey workspace

Required content:

- Task title and progress near the top.
- Prominent “Steps to Follow” control.
- One primary current step with short actionable instruction.
- Checklist progress, with completion states that are easy to scan.
- Persistent microphone near the bottom labelled “Ask Raasta anything”.
- Optional suggested prompts as examples only; free-form speech must remain available.

Generated tasks use a separate, transient workspace with an independent completion/undo action for each checkpoint, visible overall progress, and a clear indication of the next pending checkpoint. Completion is controlled by the application; AI responses cannot update checkpoint state. This workspace does not use or alter the curated bank journey or its history.

The workspace should not expose every procedural detail at once. Secondary explanations and evidence notes are progressively disclosed.

## Roadmap overlay

The overlay is a readable timeline distinguishing completed, current, and upcoming steps. It must have a clear close control and restore the exact prior workspace state. It should not become a second dense workspace.

## Contextual assistance

Responses use a concise structure:

1. What to do.
2. Why it matters.
3. What comes next.

If the question reveals a potentially important requirement not in the curated roadmap, suggest it as an item to verify rather than silently asserting it as fact.

## History

History is a separate page, not a dashboard feed. Each card shows task name, progress, status, and a reopen action. Reopening restores the saved current step and checklist state.

## Language preference

Language selection is a persistent preference, not a separate journey. The UI should expose it without crowding the dashboard. If browser or provider support cannot deliver true multilingual recognition/synthesis, explain the limitation and keep the demo fallback available.

## Interaction states

| State | User sees | Allowed actions |
| --- | --- | --- |
| Idle | Ready microphone and short instruction | Start voice, open history |
| Listening | Active indicator, stop/cancel, interim transcript if available | Continue speaking, stop, cancel |
| Processing | Transcript and processing indicator | Cancel if safe; wait for result |
| Responding | Answer text and speech playback state | Interrupt/replay where supported, continue |
| Clarification | One focused question and reason | Answer by voice or fallback input |
| Error | Plain-language failure and recovery action | Retry, use fallback, cancel |
| Fallback | Capability/provider limitation explained | Type or use demo transcript |

## Accessibility and responsive requirements

- Keyboard-visible focus for all controls.
- Minimum comfortable touch targets.
- Semantic headings, labels, and live-region announcements for state changes.
- Sufficient color contrast without relying on color alone.
- Reduced-motion behavior.
- Layout usable at mobile widths before desktop enhancements.
