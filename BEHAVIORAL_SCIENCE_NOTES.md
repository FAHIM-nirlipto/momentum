# MOMENTUM - Behavioral Science Notes

Practical principles that shape MOMENTUM's features. Everything below is paraphrased in our own words;
no book passages are reproduced (only short names of concepts such as "habit stacking").

## How to read this document

Each principle has four parts:

- **Idea** - what it says, in plain words.
- **Source** - where we saw it. "AH" = *Atomic Habits* (James Clear), from the user's local PDF.
  "PF" = *Powerful Focus* (Thibaut Meurisse), from the user's local PDF, which is actually a **Bookey
  third-party chapter summary** of the book and not the full text. Page numbers are **PDF page indexes**
  (the page number a PDF viewer shows), not the printed book page numbers.
- **Evidence** - one of these:
  - `RESEARCH` - backed by peer-reviewed studies or meta-analyses (cited; see SOURCE_REFERENCES.md).
  - `MIXED` - some research support, but effects are small, contested, or don't replicate cleanly.
  - `FRAMEWORK` - the author's model, opinion or anecdote. Useful as a design heuristic, but not proven.
- **MOMENTUM** - the concrete feature, field, or rule it maps to.

Section 10 covers books that were NOT read from a PDF in this project (general knowledge - verify).

Guiding stance for the product: we use frameworks as UX heuristics, we only make *claims* to the user
(e.g. in coach messages or onboarding copy) that the research actually supports, and we never promise
a fixed "21 days to a habit".

---

## 1. Habit formation

### 1.1 Habits are cue-driven, repeated behaviors that become automatic
- **Idea:** A habit is a behavior that has been repeated in a stable context until the context itself
  starts it, with little conscious deliberation. Clear breaks the loop into cue, craving, response, reward.
- **Source:** AH Ch. 3 "How to Build Better Habits in 4 Simple Steps" (PDF pp. 42-53).
- **Evidence:** `RESEARCH` for the context-response core (Wood & Neal 2007; Wood & Runger 2016; Wood,
  Quinn & Kashy 2002 found a large share of daily actions are repeated in the same context).
  `FRAMEWORK` for the specific four-step loop and the "craving" stage, which is Clear's synthesis.
- **MOMENTUM:** Every habit record has a required **cue/context** (time, place, or preceding action),
  not just a name. The habit editor is structured around Cue -> Action -> Reward.

### 1.2 Implementation intentions ("When X, I will Y at Z")
- **Idea:** Stating exactly when and where you will act turns a vague wish into a pre-decided plan;
  the situation later triggers the action.
- **Source:** AH Ch. 5 "The Best Way to Start a New Habit" (PDF pp. 62-66); Clear's endnotes cite
  Gollwitzer & Sheeran and Milkman et al. 2011 (PDF p. 217).
- **Evidence:** `RESEARCH` - Gollwitzer & Sheeran 2006 meta-analysis (94 studies, medium-to-large effect,
  d ~ 0.65); Milkman et al. 2011 (writing a date/time for a flu shot raised vaccination).
- **MOMENTUM:** Habit form fields **"When"** (time) and **"Where"** (location). Goal milestones and
  focus sessions can carry an if-then plan. The AI coach rewrites vague habits ("exercise more") into
  if-then form and asks the user to confirm.

### 1.3 Habit stacking - anchor the new habit to an existing one
- **Idea:** Use something you already do reliably as the trigger for the new behavior
  ("after I pour my coffee, I will ...").
- **Source:** AH Ch. 5 (PDF pp. 66-71); Clear credits BJ Fogg's related "Tiny Habits" anchor idea.
- **Evidence:** `RESEARCH` (indirectly) - it is a special case of an implementation intention with an
  action-based cue. `FRAMEWORK` for the "stacking chains" extension.
- **MOMENTUM:** Field **"After I ___, I will ___"** (anchor picker can suggest the user's existing
  well-established habits). Optional "stack" view that chains a morning/evening routine.

### 1.4 Start tiny: the two-minute / minimum version
- **Idea:** Shrink a new habit to a version so small it is almost impossible to skip (open the notes,
  put on running shoes). Master showing up before optimizing the amount.
- **Source:** AH Ch. 13 "How to Stop Procrastinating by Using the Two-Minute Rule" (PDF pp. 131-138),
  including the "standardize before you optimize" idea (p. 135).
- **Evidence:** `FRAMEWORK` (Clear; Fogg's Tiny Habits). Consistent with research that ability/ease
  lowers the threshold for action (Fogg Behavior Model, which is itself a design model rather than a
  tested theory) and that habit strength grows with repetitions (Lally et al. 2010).
- **MOMENTUM:** Every habit has a **Minimum action** field ("2-minute version") alongside the
  **Full version**. On low-energy days the check-in offers "Log minimum version" and it counts as a
  kept day. Coach suggests a smaller minimum when a habit is missed repeatedly.

### 1.5 Repetitions, not days, build automaticity - and it takes a while
- **Idea:** Automaticity rises with the number of repetitions in a stable context, quickly at first and
  then levelling off. There is no magic number of days.
- **Source:** AH Ch. 11 "Walk Slowly, but Never Backward" (PDF pp. 116-121); endnote cites Lally et al.
  (PDF p. 225).
- **Evidence:** `RESEARCH` - Lally, van Jaarsveld, Potts & Wardle 2010: median ~66 days to reach the
  automaticity plateau, range 18-254 days, varying with the behavior and person. The "21 days" myth has
  no support.
- **MOMENTUM:** Show **repetition count** and a **"habit strength" curve** (asymptotic) instead of
  a "21-day challenge". Onboarding copy says "most habits take around 2-3 months, sometimes much longer".
  Optionally a self-report automaticity check (short SRBAI-style question) every few weeks.

### 1.6 Make it attractive: temptation bundling
- **Idea:** Pair something you need to do with something you enjoy, and only allow the enjoyable thing
  during the needed thing (podcast only while walking).
- **Source:** AH Ch. 8 "How to Make a Habit Irresistible" (PDF pp. 93-96).
- **Evidence:** `RESEARCH` - Milkman, Minson & Volpp 2014 (audiobooks only at the gym increased gym
  visits, effect faded over time). Effect is real but modest.
- **MOMENTUM:** Optional **"Pair with (treat)"** field on habits and focus sessions; reminder text uses it.

### 1.7 Make it satisfying: immediate reward and visible progress
- **Idea:** Behaviors with delayed payoff need an immediate small reward to be repeated. Seeing progress
  is itself rewarding.
- **Source:** AH Ch. 15 "The Cardinal Rule of Behavior Change" (PDF pp. 147-155); Ch. 16 "How to Stick
  with Good Habits Every Day" (PDF pp. 156-163, paper-clip jar and tracker examples).
- **Evidence:** `RESEARCH` for reinforcement and for self-monitoring (Harkin et al. 2016 meta-analysis:
  monitoring progress improves goal attainment, more so when recorded physically and/or reported).
  `RESEARCH` caution: heavy extrinsic rewards can undermine intrinsic motivation for activities people
  already enjoy (Deci, Koestner & Ryan 1999).
- **MOMENTUM:** Satisfying one-tap check-in with subtle animation; progress rings; "deposit" metaphor
  (hours invested in a skill). Avoid points/coins economies that turn intrinsic goals into chores.

### 1.8 Social environment shapes habits
- **Idea:** We copy the habits of people close to us, of groups we belong to, and of people we admire.
  Joining a group where the desired behavior is normal makes it easier.
- **Source:** AH Ch. 9 "The Role of Family and Friends in Shaping Your Habits" (PDF pp. 97-105).
- **Evidence:** `RESEARCH` for social norms influencing behavior in general. `MIXED` for "social
  contagion" network claims (e.g. Christakis & Fowler-type findings are debated).
- **MOMENTUM:** Optional accountability partner and small groups (later phase); habit templates labelled
  "what people like you do" only if real aggregate data supports it.

### 1.9 Keep it in the Goldilocks zone
- **Idea:** Motivation is highest when a task is just at the edge of current ability - not boring,
  not overwhelming. Expect boredom; professionals keep going when it is not exciting.
- **Source:** AH Ch. 19 "The Goldilocks Rule" (PDF pp. 182-188).
- **Evidence:** `MIXED` - related to flow research (Csikszentmihalyi) and the Yerkes-Dodson idea; Clear's
  rule is a framework, not a tested law.
- **MOMENTUM:** **Difficulty ramp** on habits and skills: after N consecutive kept repetitions the coach
  proposes a slight increase; after misses it proposes scaling down. User always confirms.

---

## 2. Breaking habits

### 2.1 Invert the four laws
- **Idea:** To weaken a bad habit, make the cue invisible, the behavior unattractive, the action hard,
  and the outcome unsatisfying.
- **Source:** AH Ch. 7 (PDF pp. 81-85), Ch. 10 (PDF pp. 106-114), Ch. 14 (PDF pp. 139-145), Ch. 17
  (PDF pp. 165-170); summary tables on PDF pp. 85, 114, 145, 170.
- **Evidence:** `FRAMEWORK` as a whole; individual pieces have support (cue removal, friction,
  commitment devices - see below).
- **MOMENTUM:** **Behavior plan** for each bad habit with four slots: *Hide the cue / Reframe it /
  Add friction / Add a consequence*.

### 2.2 Understand the underlying need before replacing it
- **Idea:** Bad habits often solve a real need (stress relief, connection, novelty). Reframing the
  behavior and finding another way to meet the same need works better than pure suppression.
- **Source:** AH Ch. 10 "How to Find and Fix the Causes of Your Bad Habits" (PDF pp. 106-114).
- **Evidence:** `RESEARCH` for competing-response substitution in habit reversal training (Azrin & Nunn
  1973 and later clinical work). `FRAMEWORK` for Clear's "craving -> underlying motive" mapping.
- **MOMENTUM:** On logging a slip, optional "What did you need right then?" (bored / stressed / tired /
  lonely / avoiding something). The plan has a **"Replacement behavior"** field.

### 2.3 Track urges and slips, not only abstinence
- **Idea:** Becoming aware of when a habit fires is the first step to interrupting it.
- **Source:** AH Ch. 4 "The Man Who Didn't Look Right" - Habit Scorecard and Pointing-and-Calling
  (PDF pp. 54-61).
- **Evidence:** `RESEARCH` - Quinn, Pascoe, Wood & Neal 2010 found vigilant monitoring ("don't do it")
  was one of the more effective ways to inhibit strong unwanted habits; awareness training is a core
  component of habit reversal. Mindful "urge surfing" has small-trial support (Bowen & Marlatt 2009).
- **MOMENTUM:** **Urge log** (one tap: "urge resisted" vs "slipped") with time/context. Weekly heatmap
  showing when urges cluster. Short "ride the urge" 90-second timer.

### 2.4 Commitment devices and one-time choices
- **Idea:** Make a decision in the present that restricts your future options (block a site, unsubscribe,
  buy small portions). One good one-time decision can replace many daily acts of willpower.
- **Source:** AH Ch. 14 "How to Make Good Habits Inevitable and Bad Habits Impossible" (PDF pp. 139-145).
- **Evidence:** `RESEARCH` - Ariely & Wertenbroch 2002 (self-imposed deadlines); Gine, Karlan & Zinman 2010
  (commitment savings contract for smoking cessation). Uptake is often low; people who need them most
  may avoid them.
- **MOMENTUM:** **One-time actions checklist** inside each bad-habit plan ("remove app from home screen",
  "log out of X"), each ticked once. Optional website/app block lists during focus sessions.

### 2.5 Habit contracts and accountability
- **Idea:** Making a broken promise visibly costly (socially or financially) adds an immediate
  consequence to a bad habit.
- **Source:** AH Ch. 17 "How an Accountability Partner Can Change Everything" (PDF pp. 165-170).
- **Evidence:** `MIXED` - commitment contracts work for some people (Gine et al. 2010); public reporting
  strengthened monitoring effects in Harkin et al. 2016.
- **MOMENTUM:** Optional written **habit contract** (text + chosen partner) and weekly auto-summary to a
  partner, both strictly opt-in. No money handling in v1.

---

## 3. Environment design

### 3.1 Environment beats willpower
- **Idea:** People who seem disciplined often simply face fewer temptations because their surroundings
  are arranged well. Design the room, not just the resolve.
- **Source:** AH Ch. 6 "Motivation Is Overrated; Environment Often Matters More" (PDF pp. 72-80) and
  Ch. 7 "The Secret to Self-Control" (PDF pp. 81-85; Vietnam heroin study example p. 82).
- **Evidence:** `RESEARCH` - Hofmann et al. 2012 experience-sampling: high self-control people report
  fewer temptations rather than winning more battles; Robins et al. 1974 found most returning soldiers did
  not relapse after a change of environment. The strong form of "willpower as a depleting tank" (ego
  depletion) did not replicate well (Hagger et al. 2016) - so don't lean on that story.
- **MOMENTUM:** Each habit/bad-habit plan includes **"Environment setup"** tasks. Coach copy says
  "change the setup" rather than "try harder".

### 3.2 Friction up for bad, friction down for good
- **Idea:** Reduce the number of steps between you and good behaviors (prepare the night before);
  add steps between you and bad ones. Also stated in PF Day 7 as making undesired actions hard and
  desired actions easy.
- **Source:** AH Ch. 12 "The Law of Least Effort" (PDF pp. 122-130, "prime the environment" p. 127);
  PF Ch. 7 "Day 7 - Eliminating friction and energy waste" (PF PDF pp. 31-32, 67-69).
- **Evidence:** `RESEARCH`-consistent (default and choice-architecture effects are well documented);
  the exact framing is `FRAMEWORK`.
- **MOMENTUM:** Behavior plans have **Friction DOWN (for good)** and **Friction UP (for bad)** lists.
  Evening shutdown prompts "prepare tomorrow's first focus task" (one friction-down action).

### 3.3 Make cues visible; one space, one use
- **Idea:** Put cues for good habits where you will see them; give each space or device a single main
  purpose so the context triggers the right mode.
- **Source:** AH Ch. 6 (PDF pp. 74-78, "one space, one use" p. 78).
- **Evidence:** `RESEARCH` for context-dependent habits (Wood & Neal 2007). `FRAMEWORK` for "one space,
  one use".
- **MOMENTUM:** Focus session setup field **"Where"** with saved focus locations; optional "dedicated
  focus device/profile" tip in onboarding.

### 3.4 Reduce useless input and information overload
- **Idea:** Consuming more information than a decision requires breeds confusion and delay. Define what
  you need to learn, limit intake, and shift the ratio from learning toward doing.
- **Source:** PF Ch. 6 "Day 6 - Reducing useless input" (PF PDF pp. 28-29, 62-65).
- **Evidence:** `FRAMEWORK`. Related to research on testing/retrieval practice outperforming re-reading
  (Roediger & Karpicke 2006), which supports "doing" over passive input in learning.
- **MOMENTUM:** Skill-learning module tracks **Learn vs Practice minutes** and nudges toward a
  practice-heavy ratio; each skill has a defined **learning goal** to scope resources.

---

## 4. Identity

### 4.1 Identity-based habits
- **Idea:** Lasting change is easier when the habit expresses who you want to be ("I am a runner")
  rather than only a result you want. Each repetition is small evidence for that identity.
- **Source:** AH Ch. 2 "How Your Habits Shape Your Identity (and Vice Versa)" (PDF pp. 31-41).
- **Evidence:** `MIXED` - Bryan, Walton, Rogers & Dweck 2011 found noun ("be a voter") framing increased
  turnout, but later replications were weaker. Self-concept consistency is a well-established idea in
  psychology; the strong claim that identity is *the* key is Clear's framework.
- **MOMENTUM:** Optional **"Who I'm becoming"** statement per goal/area; habits link to an identity;
  weekly review shows "evidence collected" (kept repetitions) per identity. Never mandatory.

### 4.2 Systems over goals
- **Idea:** Goals set direction, but daily systems (repeatable processes) produce progress. Winners and
  losers often share the same goals.
- **Source:** AH Ch. 1 "The Surprising Power of Atomic Habits" (PDF pp. 17-30; "Plateau of Latent
  Potential" pp. 24-25).
- **Evidence:** `FRAMEWORK`. Note that goal-setting research (Locke & Latham 2002) shows specific,
  challenging goals DO improve performance - so we keep goals and attach systems to them.
- **MOMENTUM:** Each **Goal** must have at least one linked **system** (habit, recurring focus block,
  or practice routine). Goal pages show lead measures (actions) before lag measures (results).

### 4.3 Values-aligned ("love-based") goals
- **Idea:** Meurisse argues goals chosen from genuine desire last better than goals chosen to impress
  others or out of fear. The summary's own critique notes this binary is a simplification.
- **Source:** PF Ch. 1-2 "Day 1 - 15 questions" and "Day 2 - Gaining clarity regarding what you want"
  (PF PDF pp. 7-17).
- **Evidence:** `FRAMEWORK`, partly consistent with self-determination theory (Ryan & Deci 2000):
  autonomous motivation predicts persistence better than controlled motivation.
- **MOMENTUM:** Goal creation asks **"Why does this matter to you?"** and an optional autonomy check
  ("Would you still pursue this if nobody knew?"). Coach flags goals the user rates as mostly external.

---

## 5. Focus & attention

### 5.1 Attention residue
- **Idea:** When you switch tasks, part of your attention stays on the previous unfinished task,
  lowering performance on the next one.
- **Source:** Not in the two PDFs; popularised by Newport's *Deep Work* (see section 10).
- **Evidence:** `RESEARCH` - Leroy 2009. Related: switch costs in task-switching experiments
  (Rubinstein, Meyer & Evans 2001).
- **MOMENTUM:** Focus sessions are **single-task** (one intention). On ending/switching, a 10-second
  **"Park it" note** captures where you stopped and the next step, which reduces residue (Leroy's work
  suggests a ready-to-resume plan helps).

### 5.2 Clarity about the single next task enables focus
- **Idea:** Vague goals produce vague effort; knowing exactly what to work on removes the decision
  overhead that leaks attention. Identify the few high-impact tasks (80/20) and avoid busy "feel-good"
  work.
- **Source:** PF Ch. 3-4 "Day 3/Day 4 - Gaining clarity regarding what/how" (PF PDF pp. 18-23, 51-57).
- **Evidence:** `FRAMEWORK`; consistent with goal-specificity research (Locke & Latham 2002) and
  implementation intentions.
- **MOMENTUM:** **Intention per focus session** (required one-liner: "By the end I will have ___").
  Session tasks can be tagged **High-impact** vs **Busywork**; weekly review shows the ratio.

### 5.3 Interruptions are costly
- **Idea:** Being interrupted fragments work, increases stress, and takes time to resume.
- **Source:** Not in the PDFs (PF touches switching costs on PF PDF pp. 69-70).
- **Evidence:** `RESEARCH` - Mark, Gudith & Klocke 2008 (interrupted work done faster but with more
  stress and frustration); Mark, Gonzalez & Harris 2005 on fragmented work and resumption times (the
  often-quoted ~23 minutes to resume comes from this line of work - verify exact figure before quoting).
  Stothart et al. 2015: even an unanswered phone notification disrupts attention.
- **MOMENTUM:** Focus mode with **notification silence** guidance, interruption counter per session,
  and a "focus quality" score that uses interruptions, not just minutes.

### 5.4 Protect the start of the day / prepare rituals
- **Idea:** A consistent pre-work ritual conditions the mind to settle into work; avoiding early
  stimulation (phone first thing) reduces internal chatter.
- **Source:** PF Ch. 5 "Day 5 - Simplifying" (PF PDF pp. 26, 60) and Ch. 7 (PF PDF pp. 31-32, 69).
- **Evidence:** `FRAMEWORK`. Rituals as context cues fit habit research.
- **MOMENTUM:** Optional **Focus ritual** checklist shown before a session starts (water, phone away,
  close tabs, state intention).

### 5.5 Single-tasking over multitasking
- **Idea:** Doing one thing at a time produces better work than juggling.
- **Source:** General; PF Ch. 7 on switching costs (PF PDF pp. 69-70).
- **Evidence:** `RESEARCH` - Rubinstein et al. 2001 (switch costs); Ophir, Nass & Wagner 2009 (heavy
  media multitaskers did worse on filtering distraction; later studies mixed).
- **MOMENTUM:** Only one active focus session at a time; timer screen shows only the intention.

---

## 6. Distraction handling

### 6.1 Distinguish internal vs external triggers
- **Idea:** Distractions come from outside (notifications, people, noise) or inside (boredom, anxiety,
  wandering thoughts). Each type needs a different fix.
- **Source:** PF Ch. 5 "Day 5 - Simplifying", section on internal vs external distractions
  (PF PDF pp. 26-27, 59-60). Also central to Eyal's *Indistractable* (section 10).
- **Evidence:** `FRAMEWORK` as a taxonomy; mind-wandering is common and linked to lower mood
  (Killingsworth & Gilbert 2010).
- **MOMENTUM:** **Distraction capture** button during focus: one tap records the distraction and the
  trigger type (**Internal / External**) plus an optional feeling tag. Session ends with a breakdown.

### 6.2 Capture the thought instead of acting on it
- **Idea:** When an unrelated task pops into your head, write it down and return to work; the mind can
  let go once it trusts the thought is saved.
- **Source:** Not in the PDFs; associated with GTD (section 10).
- **Evidence:** `RESEARCH` - Masicampo & Baumeister 2011: making a specific plan for an unfinished goal
  reduced its intrusive thoughts during another task.
- **MOMENTUM:** The distraction capture box doubles as a **quick inbox**; captured items land in the
  task inbox after the session, not during it.

### 6.3 Reduce external triggers by design
- **Idea:** Manage notifications, set boundaries with coworkers, arrange the workspace.
- **Source:** PF Ch. 5 (PF PDF pp. 26-27, 60); AH Ch. 6 environment chapter (PDF pp. 72-80).
- **Evidence:** `RESEARCH` - notification costs (Stothart et al. 2015; Kushlev, Proulx & Dunn 2016 found
  turning notifications off reduced inattention). Mere phone-presence effect (Ward et al. 2017) is
  `MIXED` - replications are inconsistent.
- **MOMENTUM:** Pre-session checklist "Phone in another room / DND on"; status message for teammates
  (later phase); the app itself sends **no notifications during focus**.

### 6.4 Say no, eliminate, simplify
- **Idea:** Focus grows by removing commitments. Ask whether you would start this activity today knowing
  what you know now (zero-based thinking), or rebuild the week from a blank slate.
- **Source:** PF Ch. 5 "Day 5 - Simplifying" (PF PDF pp. 25-27, 58-61).
- **Evidence:** `FRAMEWORK`; sunk-cost bias itself is a recognised decision bias.
- **MOMENTUM:** Weekly review step **"Stop doing"**: list active habits/goals/projects and ask "keep,
  shrink, or drop?". Cap on simultaneously active goals (default 3) with a warning when exceeded.

---

## 7. Planning

### 7.1 Write down the key tasks each day
- **Idea:** Meurisse claims writing your key tasks each morning is among the highest-leverage
  productivity actions; pick around three and focus on finishing them.
- **Source:** PF Ch. 7 action step and quotes (PF PDF pp. 32, 42, 69).
- **Evidence:** `FRAMEWORK` (strong claim, anecdotal). Supported indirectly by implementation-intention
  and plan-making research (Gollwitzer & Sheeran 2006; Masicampo & Baumeister 2011).
- **MOMENTUM:** **Daily plan**: pick up to 3 priority tasks, each optionally scheduled into a focus block.

### 7.2 Time-block and plan realistically
- **Idea:** Give important work a specific slot; expect tasks to take longer than estimated.
- **Source:** General (Newport, Make Time - section 10); AH implementation intentions (PDF pp. 62-66).
- **Evidence:** `RESEARCH` for the planning fallacy (Buehler, Griffin & Ross 1994) and specific plans.
- **MOMENTUM:** Time tracking compares **planned vs actual** minutes per task; after a few weeks the app
  suggests a personal "estimate multiplier".

### 7.3 Specific, challenging goals with milestones and progress feedback
- **Idea:** Specific goals beat "do your best"; feedback on progress keeps effort calibrated; effort
  tends to rise as the finish line approaches.
- **Source:** General research (not from PDFs). PF Ch. 3 on closing the gap between current and desired
  state (PF PDF pp. 18-19).
- **Evidence:** `RESEARCH` - Locke & Latham 2002; Harkin et al. 2016; goal-gradient effect
  (Kivetz, Urminsky & Zheng 2006).
- **MOMENTUM:** Goals have a measurable target, deadline, and milestones; progress bars show
  "remaining" near the end to exploit the goal-gradient effect.

### 7.4 Anticipate obstacles (mental contrasting + if-then)
- **Idea:** Picture the desired outcome, then the most likely inner obstacle, then plan "if obstacle,
  then I will ...".
- **Source:** Not in the PDFs (Oettingen's WOOP); AH touches if-then planning (PDF pp. 62-66).
- **Evidence:** `RESEARCH` - mental contrasting with implementation intentions improved outcomes in
  several studies (e.g. Duckworth et al. 2011).
- **MOMENTUM:** Goal and habit forms include **"Likely obstacle"** and **"If that happens, I will ___"**.
  This same field powers the recovery plan (section 9).

---

## 8. Reflection / review

### 8.1 Regular review
- **Idea:** Without reflection we rationalize and cannot tell whether we are improving. Clear describes an
  annual review (what went well / what didn't / what I learned) and a mid-year check on values.
- **Source:** AH Ch. 20 "The Downside of Creating Good Habits" (PDF pp. 189-198; review practices pp. 194-195).
- **Evidence:** `RESEARCH`-consistent - self-monitoring and feedback improve goal attainment (Harkin et al.
  2016). The specific review templates are `FRAMEWORK`.
- **MOMENTUM:** **Weekly review** (guided, ~10 min): wins, misses, lessons, stop-doing, next week's top 3,
  plus metrics (focus hours, habit consistency, urges resisted). **Monthly/annual** review templates with
  the three questions; a **values check** every 6 months.

### 8.2 Measure the right thing (avoid Goodhart's trap)
- **Idea:** Tracking is useful but a number can replace the real aim (streak becomes the goal instead of
  health). Track only what matters, and track immediately after the behavior.
- **Source:** AH Ch. 16 (PDF pp. 156-163; tracking rules p. 160; Goodhart's law p. 162).
- **Evidence:** `RESEARCH` for monitoring benefits (Harkin et al. 2016); Goodhart's law is an economics
  observation, not an experiment.
- **MOMENTUM:** Limit on how many habits are actively tracked (soft cap 5, warn beyond). Weekly review asks
  "Is this metric still measuring what you care about?". Track-on-completion = the check-in button appears
  right in the focus/habit end screen.

### 8.3 Fresh starts
- **Idea:** Temporal landmarks (new week, month, birthday) make people more willing to start aspirational
  behaviors, because they create a feeling of a new chapter.
- **Source:** Not in the PDFs.
- **Evidence:** `RESEARCH` - Dai, Milkman & Riis 2014 (fresh start effect).
- **MOMENTUM:** Weekly review on Sunday/Monday; coach proposes restarting lapsed habits at the next
  landmark ("new week starts tomorrow - want to restart with the minimum version?").

---

## 9. Recovery after lapses

### 9.1 Never miss twice
- **Idea:** A single miss does little harm; the danger is the second miss that starts a new pattern.
  Get back on track quickly, even with a reduced version.
- **Source:** AH Ch. 16 "How to Stick with Good Habits Every Day" (PDF pp. 160-161); endnote p. 230.
- **Evidence:** `RESEARCH` (partial) - Lally et al. 2010 found missing one opportunity did not
  materially affect the habit formation curve (Clear cites this in his endnote, PDF p. 230). The
  "twice" threshold itself is a heuristic.
- **MOMENTUM:** Core metric is **Recovery rate** = share of misses followed by a completion on the next
  scheduled occurrence, plus **"Comebacks"** count. After a miss, the next occurrence is flagged
  "Recovery day - minimum version is fine".

### 9.2 Avoid shame streaks; treat a lapse as data
- **Idea:** All-or-nothing thinking after one slip ("I've blown it") drives full relapse. A compassionate,
  curious response increases the chance of trying again.
- **Source:** AH Ch. 16 (PDF p. 161, warning against all-or-nothing); relapse-prevention literature.
- **Evidence:** `RESEARCH` - Marlatt & Gordon's abstinence violation effect (relapse prevention model);
  Breines & Chen 2012: self-compassion after failure increased motivation to improve. Research on broken
  streaks suggests a broken streak can reduce subsequent engagement (Silverman & Barasch, J. Consumer
  Research 2023 - verify details).
- **MOMENTUM:** No red "streak lost - 0 days" screens. Show **consistency %** over 30 days (e.g. 24/30),
  longest streak as a secondary stat, and allow planned **rest days / skips** that don't count as misses.
  Slip log asks "What happened? What will you do next time?" with neutral language. Coach tone rules:
  no guilt words.

### 9.3 Pre-written recovery plan
- **Idea:** Decide in advance what you will do after a lapse, when you are calm, so you don't have to
  decide when discouraged.
- **Source:** Builds on AH implementation intentions (PDF pp. 62-66) and never-miss-twice (PDF pp. 160-161).
- **Evidence:** `RESEARCH` - implementation intentions targeting setbacks/obstacles (Gollwitzer & Sheeran
  2006); relapse-prevention coping plans.
- **MOMENTUM:** Each habit and bad-habit plan has a **Recovery plan** field ("If I miss, next time I will
  ___"). It is surfaced automatically on the day after a miss.

### 9.4 Show the long view
- **Idea:** Results lag behind effort (Clear's "plateau of latent potential"); early lack of visible
  progress is normal.
- **Source:** AH Ch. 1 (PDF pp. 23-25).
- **Evidence:** `FRAMEWORK` (metaphor), consistent with the slow, curved habit formation data (Lally 2010).
- **MOMENTUM:** Charts default to 90-day and cumulative views ("total hours invested in Spanish") so a
  bad week does not dominate the picture.

---

## 10. Other books - NOT read from a PDF in this project (general knowledge - verify)

These summaries are from general knowledge of the books. They were not checked against the texts in this
project; verify chapter details before quoting.

### 10.1 Deep Work - Cal Newport (2016)
- **Idea:** Cognitively demanding, distraction-free work is increasingly valuable and rare. Schedule it
  deliberately (monastic, bimodal, rhythmic, or journalistic styles), embrace boredom, limit shallow work,
  use a shutdown ritual. Newport popularised Leroy's attention residue.
- **Evidence:** `FRAMEWORK` (Newport) + `RESEARCH` for attention residue (Leroy 2009) and switch costs.
- **MOMENTUM:** **Deep vs shallow** tag on focus sessions; deep-hours weekly target; **Shutdown ritual**
  (review tomorrow, park open loops, say "done"); preset rhythms (e.g. daily 90-min deep block).

### 10.2 Indistractable - Nir Eyal (2019)
- **Idea:** Distraction is mostly an escape from internal discomfort. Master internal triggers (notice,
  write down, surf the urge, reframe the task), make time for traction (timeboxing from values), hack back
  external triggers, prevent distraction with pacts (effort, price, identity pacts).
- **Evidence:** `FRAMEWORK`; components align with urge surfing (Bowen & Marlatt 2009) and commitment
  devices.
- **MOMENTUM:** Distraction capture asks for the **feeling** behind internal triggers; "10-minute rule"
  (wait 10 minutes before giving in) timer; **pacts** inside behavior plans; values-based weekly schedule.

### 10.3 The Power of Habit - Charles Duhigg (2012)
- **Idea:** The cue-routine-reward habit loop; to change a habit, keep the cue and reward but swap the
  routine; keystone habits trigger wider change; belief and groups help change stick.
- **Evidence:** `MIXED` - the "Golden Rule of habit change" (keep cue and reward, change routine) mirrors
  competing-response training (`RESEARCH`); "keystone habits" is a `FRAMEWORK` concept.
- **MOMENTUM:** Bad-habit plan field **"Replacement routine"** using the same cue; coach can mark one habit
  as a **keystone** for the user to prioritise.

### 10.4 Essentialism - Greg McKeown (2014)
- **Idea:** Do less but better. Explore options, eliminate the non-essential, and build systems that make
  executing the essential effortless; say no gracefully; protect buffers.
- **Evidence:** `FRAMEWORK`.
- **MOMENTUM:** Active-goal cap; "Stop doing" step in review; **buffer time** setting in daily planning
  (e.g. plan only 70% of available hours).

### 10.5 Make Time - Jake Knapp & John Zeratsky (2018)
- **Idea:** Pick one daily **Highlight**, then use laser tactics against "infinity pools" (endless feeds)
  and "busy bandwagon"; energize; reflect nightly on what worked.
- **Evidence:** `FRAMEWORK`.
- **MOMENTUM:** **Daily Highlight** (one top priority, shown prominently above the top-3 list); short
  nightly reflection ("Did I do my Highlight? What helped?").

### 10.6 Getting Things Done - David Allen (2001; rev. 2015)
- **Idea:** Capture everything into a trusted inbox, clarify each item (next action? project?), organise
  by context, review weekly, then engage. The weekly review keeps the system trustworthy.
- **Evidence:** `FRAMEWORK`; capture and planning reducing intrusive thoughts is supported by Masicampo &
  Baumeister 2011.
- **MOMENTUM:** Universal **quick capture** (also from distraction log) -> **Inbox** -> clarify to task/
  habit/goal/delete; **next action** field on projects; weekly review includes "empty the inbox".

### 10.7 Tiny Habits / Fogg Behavior Model - BJ Fogg (2009 paper; 2019 book)
- **Idea:** Behavior happens when Motivation, Ability and a Prompt converge (B = MAP). When a behavior
  doesn't happen, make it easier or add a prompt before trying to raise motivation. Anchor tiny behaviors
  after existing routines and celebrate immediately.
- **Evidence:** `FRAMEWORK` - a design model widely used in persuasive technology; the 2009 paper is a
  conceptual model rather than an experimental test.
- **MOMENTUM:** Troubleshooter when a habit fails: "Was the prompt missing? Was it too hard? Was
  motivation low?" -> suggests anchor change, smaller minimum, or reconnecting to the "why". Optional
  **celebration** micro-moment on check-in.

### 10.8 Skill learning (research, not a book)
- **Idea:** Durable learning comes from deliberate practice on specific weaknesses with feedback,
  retrieval practice (testing yourself), and spacing practice over time.
- **Evidence:** `RESEARCH` - Ericsson et al. 1993 (deliberate practice; later meta-analysis by Macnamara
  et al. 2014 shows practice explains less variance than claimed); Roediger & Karpicke 2006 (testing
  effect); Cepeda et al. 2006 (spacing).
- **MOMENTUM:** Skill module: practice sessions with a **specific sub-skill target**, a **feedback/
  mistake note**, scheduled **spaced reviews**, and a self-quiz prompt at session end.

---

## 11. Design rules derived from the above (summary)

1. Every habit = cue (or "After I ___") + full version + **minimum version** + recovery plan.
2. Primary success metrics = **consistency %** and **recovery rate**, not unbroken streaks.
3. Bad habits get a **behavior plan**: hide cue / reframe / friction up / consequence / replacement /
   one-time actions, plus an urge log.
4. Every focus session starts with **one intention**, supports **distraction capture**
   (internal/external), and ends with a "park it" note.
5. Goals require a linked system and an if-then obstacle plan; active goals are capped.
6. **Weekly review** is a first-class feature, scheduled at a fresh-start landmark.
7. Coach language: no shame, no "21 days", honest about evidence ("research suggests" only when it does).
8. Gamification stays light (progress, celebration) - no reward economies that crowd out intrinsic
   motivation.
