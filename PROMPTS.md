# Prompt record

## 2026-12-09T13:23:09.733Z - User message

````text
The original task is in @TT.pdf. You have a plan description in @PLAN.md. I want you to organize task completion between different agents. Use @architect to create a technical description of implementation. Use @coder to complete (can run up to 3 at once). And use a @reviewer to check afterwords. You have authority to make descitions on matters not touched by the plan. When the project is complete list the descitions you've made. 
````

## 2026-12-09T13:24:32.735Z - User response to structured question

````text
Allow installation
````

## 2026-12-09T13:24:51.840Z - User response to structured question

````text
Allow verification
````

## 2026-12-09T13:26:11.000Z - User response to structured question

````text
Plan only
````

## 2026-12-10T09:36:43.649Z - User message

````text
Make a couple of changes to the game: 
- use fonts from leathal company
- shorten description to 1 line on all cards
- make road go in one direction. make a border (forest) on both sides of the road just outside of the view (if it is centered on the road)
- fix service bay platform texture (it sticks through the road (move it further from the road)
- introduce new currency which is rewarded after each wave is completed
- make other cars available for purchase for the new currency 
- improve visual effects for area effects (currently effects for chain lightning and burning trail are not immediately apparent)
````

## 2026-12-10T09:40:15.113Z - User response to structured question

````text
Checkpoint stage
````

## 2026-12-10T09:40:15.113Z - User response to structured question

````text
Use close match
````

## 2026-12-10T09:41:58.031Z - User message

````text
Do not increase health of zombiles, just increase the quantity.
Fix car collisions (currently collisions are counted from the center of the vehical)
````

## 2026-12-10T09:44:55.893Z - User response to structured question

````text
Run tests and build (Recommended)
````

## 2026-12-10T09:46:22.458Z - User response to structured question

````text
Require progress (Recommended)
````

## 2026-12-10T10:00:20.264Z - User message

````text
Make the forest on the border untraversable
Bring back object generation beside the road (houses, trees, etc)
Make obstacle generation denser on the road (more abandoned cars and bricks)
Collision with zombies still happens in the middle of the car. I want the car to deal damage when high enough speed is reached and push zombies if they are still alive. Pushing zombies should slow down the car
````

## 2026-12-10T10:02:11.080Z - User response to structured question

````text
Run tests and build (Recommended)
````

## 2026-12-10T10:14:01.386Z - User message

````text
Remove the image doubling effect. Make a particle animation for enemy death (they should pop with blood splatter). Increase weapon damage. Default machinegun should kill a default zombie in approximately 0.5 seconds. Scale other weapons and perks accordingly
````

## 2026-12-10T10:15:49.428Z - User response to structured question

````text
Run tests and build (Recommended)
````

## 2026-12-10T10:16:05.239Z - User response to structured question

````text
Whole screen
````

## 2026-12-10T10:16:25.396Z - User message

````text
Correction. THe doubling happens on movement only 
````

## 2026-12-10T10:22:42.696Z - User message

````text
Make the death animation more expressive (more blood and leave blood trais on the ground). Add an effect for the car, when it passes a pool of blood it should leave a blood trail for some time. Make parts of dead enemies stay on the road and work as collision objects (slowing down the vehical). Make sure they dispawn when the car rides far enough. 
````

## 2026-12-10T10:26:59.909Z - User response to structured question

````text
Slowdown only (Recommended)
````

## 2026-12-10T10:36:16.992Z - User message

````text
Mark critical hits with appearing text: crit! Add different animations for all kinds of weapons. Currently machine gun and hunter dron have the same animation; shockwave and valatile infection as well (make volatile infection a stincky cloud, burning trail should leave fire tracks from the wheels). Add fire to some obstacle cars. 

Currently after each checkpoint the car is spawned on the road. Make checkpoints seamless, leave the car in the bay and allow the player to ride out of it himself.

Utilize models from the bruno-simon distro. Trees, boxes, benches, signs, lanterns. Replace car models for second and the third vehical with models from the distro as well. Use grass mechanic from bruno simon (car destroys grass behind it)
````

## 2026-12-10T10:38:37.540Z - User response to structured question

````text
Run tests and build (Recommended)
````

## 2026-12-10T10:40:48.013Z - User response to structured question

````text
I have pulled the git repo into @reference (add to gitignore)
````

## 2026-12-10T10:43:01.456Z - User message

````text
Make sombies leave behind bigger boddy parts (body, and the head). currently the debris is too small to interract with the vehical). 
Swap the left and right controls (currently they are inverted)
````

## 2026-12-10T11:04:44.852Z - User message

````text
There is a problem with the imported vehicals. Restore original low polies. 

In addition to the new trees return some dead trees (models you've previously made)

Enemy bodyparts are not draggable. THey just slow down the vehical. I want the car to interact with them.

Remove boxes and lanterns. They do not fit the setting

````

## 2026-12-10T11:08:15.294Z - User response to structured question

````text
Run tests and build (Recommended)
````

## 2026-12-10T11:28:10.332Z - User message

````text
Let's change the emergency recovery mechanic. When the fiel is 0 the game is over. However the user can spend credits to use the Emergency recoery (is sent to the next bay automatically). Increase fiel spawn rate 1.75 times. 

Make bodies that are dragged pop after some distance
````

## 2026-12-10T11:28:39.519Z - User response to structured question

````text
1 Credit (Recommended)
````

## 2026-12-10T11:28:39.519Z - User response to structured question

````text
Run tests and build (Recommended)
````

## 2026-12-10T11:35:26.354Z - User message

````text
Bodies should pop later. 250m or more. All body parts should implement pop mechanic (currently only body pops)
````

## 2026-12-10T11:39:29.020Z - User message

````text
Now the pop distance is too big. Make it 75m
````
