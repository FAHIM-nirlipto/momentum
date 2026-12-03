# MOMENTUM - Source References

All sources behind `BEHAVIORAL_SCIENCE_NOTES.md`. Items marked "verify" are cited from general knowledge
and should be checked before quoting in public-facing material.

## Copyright note

- The two PDFs listed below are the user's own local copies. They were read only to analyse ideas for
  product design.
- No book text is reproduced in MOMENTUM's documentation, code, prompts, seed data, or UI. Our notes are
  original paraphrases; at most a few-word concept name (e.g. "habit stacking", "two-minute rule") is used
  to identify an idea.
- The PDFs must not be committed to the repository, bundled with the app, or fed verbatim into the AI
  coach's prompts or retrieval index.
- Coach and onboarding copy should attribute named frameworks (e.g. "an idea popularised by James Clear")
  rather than imply the frameworks are MOMENTUM's own.

## 1. Books with a local PDF inspected

| Book | Author | Year | Publisher | Local file | What was inspected |
|---|---|---|---|---|---|
| *Atomic Habits: An Easy & Proven Way to Build Good Habits & Break Bad Ones* | James Clear | 2018 | Avery (Penguin Random House) | `C:\Users\fahim.hossain\Downloads\Atomic Habits by James Clear.pdf.pdf` (285 PDF pages) | Full text extracted and searched; table of contents (PDF pp. 6-7); skimmed Ch. 1-2 (pp. 17-41), Ch. 3-4 (pp. 42-61), Ch. 5-7 (pp. 62-85), Ch. 8-10 (pp. 87-114), Ch. 11-14 (pp. 116-145), Ch. 15-17 (pp. 147-170), Ch. 19-20 (pp. 182-198); endnotes for cited studies (pp. 217, 225, 230). |
| *Powerful Focus: Master Your Attention and Achieve Your Goals in One Week* | Thibaut Meurisse | year not stated in the PDF (verify) | self-published (verify) | `C:\Users\fahim.hossain\Downloads\Powerful Focus PDF.pdf` (79 PDF pages) | **Not the full book**: the file is a *Bookey* third-party summary ("Written by Bookey"). Read all pages: contents p. 6; chapter summaries Day 1-7 pp. 7-32; quotes pp. 34-42; Q&A pp. 44-70; quiz pp. 72-78. Ideas attributed to Meurisse are therefore second-hand via the summary. |

PDF page numbers are the viewer's page indexes, not printed book page numbers.

### Atomic Habits chapter-to-PDF-page map (as found)

| Ch. | Title (short) | PDF start page |
|---|---|---|
| 1 | The Surprising Power of Atomic Habits | 17 |
| 2 | How Your Habits Shape Your Identity | 31 |
| 3 | How to Build Better Habits in 4 Simple Steps | 42 |
| 4 | The Man Who Didn't Look Right | 54 |
| 5 | The Best Way to Start a New Habit | 62 |
| 6 | Motivation Is Overrated; Environment Often Matters More | 72 |
| 7 | The Secret to Self-Control | 81 |
| 8 | How to Make a Habit Irresistible | 87 |
| 9 | The Role of Family and Friends | 97 |
| 10 | How to Find and Fix the Causes of Your Bad Habits | 106 |
| 11 | Walk Slowly, but Never Backward | 116 |
| 12 | The Law of Least Effort | 122 |
| 13 | The Two-Minute Rule | 131 |
| 14 | Making Good Habits Inevitable and Bad Habits Impossible | 139 |
| 15 | The Cardinal Rule of Behavior Change | 147 |
| 16 | How to Stick with Good Habits Every Day | 156 |
| 17 | How an Accountability Partner Can Change Everything | 165 |
| 18 | The Truth About Talent | 173 |
| 19 | The Goldilocks Rule | 182 |
| 20 | The Downside of Creating Good Habits | 189 |
| - | Conclusion | 199 |
| - | Appendix (Little Lessons...) | 204 |

## 2. Books NOT inspected (general knowledge - verify)

| Book | Author | Year | Publisher |
|---|---|---|---|
| *Deep Work: Rules for Focused Success in a Distracted World* | Cal Newport | 2016 | Grand Central Publishing |
| *Indistractable: How to Control Your Attention and Choose Your Life* | Nir Eyal (with Julie Li) | 2019 | BenBella Books |
| *The Power of Habit: Why We Do What We Do in Life and Business* | Charles Duhigg | 2012 | Random House |
| *Essentialism: The Disciplined Pursuit of Less* | Greg McKeown | 2014 | Crown Business |
| *Make Time: How to Focus on What Matters Every Day* | Jake Knapp & John Zeratsky | 2018 | Currency |
| *Getting Things Done: The Art of Stress-Free Productivity* | David Allen | 2001 (rev. ed. 2015) | Viking / Penguin |
| *Tiny Habits: The Small Changes That Change Everything* | BJ Fogg | 2019 | Houghton Mifflin Harcourt |
| *Relapse Prevention: Maintenance Strategies in the Treatment of Addictive Behaviors* | G. Alan Marlatt & Judith R. Gordon (eds.) | 1985 | Guilford Press |
| *Flow: The Psychology of Optimal Experience* | Mihaly Csikszentmihalyi | 1990 | Harper & Row |
| *Rethinking Positive Thinking* (WOOP) | Gabriele Oettingen | 2014 | Current |
| *Attention Span* | Gloria Mark | 2023 | Hanover Square Press |

## 3. Research papers

Core (directly support MOMENTUM feature decisions):

1. Gollwitzer, P. M., & Sheeran, P. (2006). Implementation intentions and goal achievement: A meta-analysis
   of effects and processes. *Advances in Experimental Social Psychology, 38*, 69-119. (Also cited in AH
   endnotes, PDF p. 217.)
2. Gollwitzer, P. M. (1999). Implementation intentions: Strong effects of simple plans. *American
   Psychologist, 54*(7), 493-503.
3. Lally, P., van Jaarsveld, C. H. M., Potts, H. W. W., & Wardle, J. (2010). How are habits formed:
   Modelling habit formation in the real world. *European Journal of Social Psychology, 40*(6), 998-1009.
   (Online 2009; AH endnotes cite it as 2009, PDF pp. 225, 230.) Median ~66 days, range 18-254; a single
   missed opportunity did not materially affect the process.
4. Leroy, S. (2009). Why is it so hard to do my work? The challenge of attention residue when switching
   between work tasks. *Organizational Behavior and Human Decision Processes, 109*(2), 168-181.
5. Mark, G., Gudith, D., & Klocke, U. (2008). The cost of interrupted work: More speed and stress.
   *Proceedings of CHI 2008*, 107-110. ACM.
6. Mark, G., Gonzalez, V. M., & Harris, J. (2005). No task left behind? Examining the nature of fragmented
   work. *Proceedings of CHI 2005*, 321-330. ACM. (Source of the commonly quoted resumption-time figure -
   verify the exact number before quoting.)
7. Milkman, K. L., Minson, J. A., & Volpp, K. G. M. (2014). Holding the Hunger Games hostage at the gym:
   An evaluation of temptation bundling. *Management Science, 60*(2), 283-299.
8. Dai, H., Milkman, K. L., & Riis, J. (2014). The fresh start effect: Temporal landmarks motivate
   aspirational behavior. *Management Science, 60*(10), 2563-2582.
9. Harkin, B., Webb, T. L., Chang, B. P. I., Prestwich, A., Conner, M., Kellar, I., Benn, Y., & Sheeran, P.
   (2016). Does monitoring goal progress promote goal attainment? A meta-analysis of the experimental
   evidence. *Psychological Bulletin, 142*(2), 198-229.
10. Fogg, B. J. (2009). A behavior model for persuasive design. *Proceedings of the 4th International
    Conference on Persuasive Technology (Persuasive '09)*. ACM.
11. Milkman, K. L., Beshears, J., Choi, J. J., Laibson, D., & Madrian, B. C. (2011). Using implementation
    intentions prompts to enhance influenza vaccination rates. *PNAS, 108*(26), 10415-10420. (Cited in AH
    endnotes, PDF p. 217.)

Habit and self-control background:

12. Wood, W., & Neal, D. T. (2007). A new look at habits and the habit-goal interface. *Psychological Review,
    114*(4), 843-863.
13. Wood, W., & Runger, D. (2016). Psychology of habit. *Annual Review of Psychology, 67*, 289-314.
14. Wood, W., Quinn, J. M., & Kashy, D. A. (2002). Habits in everyday life: Thought, emotion, and action.
    *Journal of Personality and Social Psychology, 83*(6), 1281-1297.
15. Hofmann, W., Baumeister, R. F., Forster, G., & Vohs, K. D. (2012). Everyday temptations: An experience
    sampling study of desire, conflict, and self-control. *Journal of Personality and Social Psychology,
    102*(6), 1318-1335.
16. Hagger, M. S., Chatzisarantis, N. L. D., et al. (2016). A multilab preregistered replication of the
    ego-depletion effect. *Perspectives on Psychological Science, 11*(4), 546-573.
17. Robins, L. N., Davis, D. H., & Goodwin, D. W. (1974). Drug use by U.S. Army enlisted men in Vietnam: A
    follow-up on their return home. *American Journal of Epidemiology, 99*(4), 235-249. (Vietnam example
    discussed in AH Ch. 7, PDF p. 82.)
18. Quinn, J. M., Pascoe, A., Wood, W., & Neal, D. T. (2010). Can't control yourself? Monitor those bad
    habits. *Personality and Social Psychology Bulletin, 36*(4), 499-511.
19. Azrin, N. H., & Nunn, R. G. (1973). Habit-reversal: A method of eliminating nervous habits and tics.
    *Behaviour Research and Therapy, 11*(4), 619-628.
20. Bowen, S., & Marlatt, A. (2009). Surfing the urge: Brief mindfulness-based intervention for college
    student smokers. *Psychology of Addictive Behaviors, 23*(4), 666-671.
21. Breines, J. G., & Chen, S. (2012). Self-compassion increases self-improvement motivation. *Personality
    and Social Psychology Bulletin, 38*(9), 1133-1143.
22. Silverman, J., & Barasch, A. (2023). On or off track: How (broken) streaks affect consumer decisions.
    *Journal of Consumer Research, 49*(6). (verify volume/pages)

Motivation, goals, commitment:

23. Locke, E. A., & Latham, G. P. (2002). Building a practically useful theory of goal setting and task
    motivation: A 35-year odyssey. *American Psychologist, 57*(9), 705-717.
24. Kivetz, R., Urminsky, O., & Zheng, Y. (2006). The goal-gradient hypothesis resurrected. *Journal of
    Marketing Research, 43*(1), 39-58.
25. Ryan, R. M., & Deci, E. L. (2000). Self-determination theory and the facilitation of intrinsic
    motivation, social development, and well-being. *American Psychologist, 55*(1), 68-78. (Also referenced
    in the Bookey summary's critique, PF PDF p. 17.)
26. Deci, E. L., Koestner, R., & Ryan, R. M. (1999). A meta-analytic review of experiments examining the
    effects of extrinsic rewards on intrinsic motivation. *Psychological Bulletin, 125*(6), 627-668.
27. Ariely, D., & Wertenbroch, K. (2002). Procrastination, deadlines, and performance: Self-control by
    precommitment. *Psychological Science, 13*(3), 219-224.
28. Gine, X., Karlan, D., & Zinman, J. (2010). Put your money where your butt is: A commitment contract for
    smoking cessation. *American Economic Journal: Applied Economics, 2*(4), 213-235.
29. Bryan, C. J., Walton, G. M., Rogers, T., & Dweck, C. S. (2011). Motivating voter turnout by invoking the
    self. *PNAS, 108*(31), 12653-12656. (Later replications weaker.)
30. Duckworth, A. L., Grant, H., Loew, B., Oettingen, G., & Gollwitzer, P. M. (2011). Self-regulation
    strategies improve self-discipline in adolescents: Benefits of mental contrasting and implementation
    intentions. *Educational Psychology, 31*(1), 17-26.
31. Masicampo, E. J., & Baumeister, R. F. (2011). Consider it done! Plan making can eliminate the cognitive
    effects of unfulfilled goals. *Journal of Personality and Social Psychology, 101*(4), 667-683.
32. Buehler, R., Griffin, D., & Ross, M. (1994). Exploring the "planning fallacy": Why people underestimate
    their task completion times. *Journal of Personality and Social Psychology, 67*(3), 366-381.

Attention and distraction:

33. Rubinstein, J. S., Meyer, D. E., & Evans, J. E. (2001). Executive control of cognitive processes in task
    switching. *Journal of Experimental Psychology: Human Perception and Performance, 27*(4), 763-797.
34. Ophir, E., Nass, C., & Wagner, A. D. (2009). Cognitive control in media multitaskers. *PNAS, 106*(37),
    15583-15587.
35. Stothart, C., Mitchum, A., & Yehnert, C. (2015). The attentional cost of receiving a cell phone
    notification. *Journal of Experimental Psychology: Human Perception and Performance, 41*(4), 893-897.
36. Kushlev, K., Proulx, J., & Dunn, E. W. (2016). "Silence your phones": Smartphone notifications increase
    inattention and hyperactivity symptoms. *Proceedings of CHI 2016*. ACM.
37. Ward, A. F., Duke, K., Gneezy, A., & Bos, M. W. (2017). Brain drain: The mere presence of one's own
    smartphone reduces available cognitive capacity. *Journal of the Association for Consumer Research,
    2*(2), 140-154. (Replications mixed.)
38. Killingsworth, M. A., & Gilbert, D. T. (2010). A wandering mind is an unhappy mind. *Science, 330*(6006),
    932.

Skill learning:

39. Ericsson, K. A., Krampe, R. T., & Tesch-Romer, C. (1993). The role of deliberate practice in the
    acquisition of expert performance. *Psychological Review, 100*(3), 363-406.
40. Macnamara, B. N., Hambrick, D. Z., & Oswald, F. L. (2014). Deliberate practice and performance in music,
    games, sports, education, and professions: A meta-analysis. *Psychological Science, 25*(8), 1608-1618.
41. Roediger, H. L., & Karpicke, J. D. (2006). Test-enhanced learning: Taking memory tests improves
    long-term retention. *Psychological Science, 17*(3), 249-255.
42. Cepeda, N. J., Pashler, H., Vul, E., Wixted, J. T., & Rohrer, D. (2006). Distributed practice in verbal
    recall tasks: A review and quantitative synthesis. *Psychological Bulletin, 132*(3), 354-380.
