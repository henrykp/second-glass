# Footwork: rules and sources

`js/motion.js` calculates the steps. `js/figures.js` makes the pose from the steps. `tests/feet.test.js` makes sure that the steps obey these rules.

| Rule | Implementation | Source |
|---|---|---|
| Ready position: feet apart at shoulder width, bent knees, weight on the toes | The feet are 44 cm apart. The hips are low and the heels are slightly up | [Racket Rise](https://racketrise.co.uk/blog/padel-footwork-guide), [Padelium](https://padelium.io/es/posicion-basica-padel-como-pararte-moverte-cancha/) |
| Split step: a small jump that ends when the opponent hits the ball | The jump starts 0.2 s before the hit. The two feet are on the court at the hit | [Padel Rules](https://padel-rules.com/techniques/padel-footwork/), [Shadow Swing](https://shadowswing.app/guides/padel-footwork) |
| Short movement to the side: side steps, and the feet do not cross | Maximum 2.5 m. The hips point to the net | Padel Rules (1–3 m), [PlaySmash](https://playsmash.io/coaching/p2-lateral-footwork) (crossover step from 2.4 m) |
| Long movement to the side: crossover step, then side steps at the end | More than 2.5 m. The last 0.8 m has side steps | Padel Rules, Shadow Swing, Padelium |
| Movement back below a lob: turn the body to the side | The hips turn 80–90°. Crossover steps start at 1.2 m | Racket Rise, Padel Rules, [Simple Padel](https://simplepadel.com/how-to-move-your-feet-when-playing-padel/) |
| Shot after the bounce: the weight moves from the back foot to the front foot, and the back heel goes up | The weight is on the back foot at 0.5 s. The front foot touches the court 0.06 s before the hit | [S.-Alcaraz, University of Murcia](https://www.slideserve.com/ina/tema-4-fundamentos-t-cnicos-del-p-del-powerpoint-ppt-presentation), Racket Rise |
| Volley: a diagonal step with the opposite foot at the hit | The foot touches the court at the hit | Murcia, [Babolat](https://www.babolat.com/es/news-articles-blog-padel-techniques/padel-techniques.html) |
| Overhead shot: the side of the body points to the net, and the weight moves to the front foot | The back foot is almost parallel to the net | Murcia (smash), [Padel Browser](https://www.padelbrowser.com/blog/how-to-hit-a-bandeja-in-padel) (bandeja) |

## Data that the guides do not give
We selected these values by eye and with measurements:
- The duration of a step (0.16–0.29 s).
- The accurate position of the feet for each shot.
- The deceleration of the player.
- The foot angles for the bandeja and the víbora.
- The footwork in the "Double glass" drill.

The sources do not agree on two subjects:
- **End of the split step.** Most sources say that the two feet touch the court together. Murcia says that the foot away from the ball is first. We use the two feet together.
- **Limit between side steps and crossover steps.** The sources give 2.4 m or 3 m. We use 2.5 m.

The rally ends after your shot. Thus the app does not show the movement back to the base position.
