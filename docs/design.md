# Design

## Brief from the owner
The owner asked for a modern, attractive and clear interface with the quality of the best digital products. We can freely select the direction, the composition and the patterns.

**Principles**
- Visual Excellence: composition, hierarchy, palette, typography, and a balance of space and density.
- Intuitive Interaction: predictable behavior, natural navigation, low mental load, clear actions.
- Focus & Clarity: attention on the current drill. The interface shows complex functions step by step.
- Meaningful Motion: movement explains a change of state.
- Feedback & Engagement: fast feedback, visible progress, clear errors, motivation.
- Consistency: one design system.
- Attention to Detail: hover, focus, active, disabled, loading, empty, success and error states.
- Accessibility & Responsiveness: WCAG 2.2 AA, and easy use on different devices.
- Performance Perception: the app feels fast.
- Distinctive Identity: a character that comes from the subject.

**References:** Work & Co, ustwo, Instrument, Fantasy, Bakken & Bæck, Pentagram, Apple, Linear, Stripe, Notion, Figma, Duolingo, Brilliant and Headspace. The brief also names [Sway](https://ustwo.com/work/sway/) and [Today at Apple](https://www.work.co/clients/apple/). These references show the necessary quality. The design must be original.

**Do not use** templates or decoration without a purpose. Each gradient, shadow, card and round corner must have a reason.

**At the end,** do a design review of the primary scenarios and correct the problems.

## Lessons from the references
- Sway gives feedback at the moment of the action. It shows progress and does not punish the user.
- Today at Apple uses a regular practice rhythm and different layouts for different screens.

## Problems of the initial interface
- The decisions were on the right and the ball was on the left. One question was in three locations.
- A white panel used one quarter of the screen.
- The rallies had no end, no goal and no visible progress.
- The review was a long text without a primary message.

## Direction
**Idea:** the interface uses the visual language of the court. The court fills the screen. Decisions always show in one location below the ball. The court itself shows the progress.

- **Shape.** Lines are 2 px wide, as on a court. Corners are almost square. Only items related to the ball are round.
- **Fonts.** Sofia Sans Extra Condensed is for large text. Golos Text is for text that you read.
- **Logo.** The logo is the Russian letter «П» with a ball in it. It also looks like a glass court from above.
- **Navigation.** The menu is on the left: Map, Theory, Court, view and settings. It does not touch the top edge. Thus it is the same in a window and in full screen.
- **Skill map (home screen).** The map shows half of a court. Each drill is in its own zone, and a ring shows the average score. The screen also shows the next recommended drill, the week, the theory and the errors.
- **Start.** A large list shows all drills. Only the selected drill shows its details.
- **Decision.** The bottom panel shows "Spot → Timing → Shot". Each position has a direction arrow. Each timing and shot has a small flight diagram.
- **Set.** A set has 10 rallies, or 3 long rallies. The summary shows the average score, the weak skill and the next step. A repeated ball does not change the score.
- **Review.** The review shows a large score and opens the weakest part. One click opens each other part. The replay timeline shows each contact of the ball.
- **Theory.** The step text is below the diagram. The white sheet shows only the primary points and the usual errors.

## Design review
We found and corrected these problems:
- The court diagram hid the corner from which the ball comes. The diagram is now on the opposite side.
- The decision panel could hide the ball, and high lobs went out of the frame. The camera now tilts. At 1440 × 900 the ball was visible in all 140 position pauses. The panel hid it one time in 122 shot pauses.
- After a mouse click, the space bar pressed the button again and did not start the rally.
- The space bar did not operate correctly for keyboard users. The key now belongs to the item with the focus.
- On the skill map, labels touched the rings, and the court was small.
- On a phone, the shots did not fit, the topic list filled the screen, and the review hid the court.
- A large low score can discourage the user. Thus the review always shows a reason and an action near the score.

## Color system
The owner asked for low mental load, stable color meanings and a link between theory and practice. The colors must obey WCAG 2.2 AA. There must be two themes with separate contrast and saturation settings. The references are Apple HIG, IBM Carbon, Material Design 3, Stripe, Linear and Brilliant.

| Color | Meaning | Variable |
|---|---|---|
| Neutral gray, graphite | background, surfaces, text | `--bg --surface --sunken --text --soft` |
| Blue | you can click it, current step, selected item | `--accent --tint` |
| Yellow | the ball and its flight | `--ball` |
| White on the court | you, your position, your target, your shot | `--me` |
| Light blue | partner | `--pa` |
| Orange | opponents | `--opp` |
| Green, ochre, pink | good, fair, weak. An icon, a word or a number is always near the color | `--ok --fair --weak` |
| Dark layer with a white ring | the control that the tour names | `--veil --halo --glow` |

**Current step.** The theory diagram dims the players that are not part of the step. The court diagram makes the unused half darker. The step text underlines the first mention of each player and the ball in its color.

**Rule for new screens.** Use only colors from the variables. Before you use a new color, add it to `css/app.css` for the two themes and to `tests/color.test.js`.
