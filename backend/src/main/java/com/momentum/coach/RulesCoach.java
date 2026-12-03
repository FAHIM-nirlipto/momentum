package com.momentum.coach;

import com.momentum.behavior.BehaviorService;
import com.momentum.common.Db;
import com.momentum.habit.HabitMath;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Deterministic coach. Works with no AI at all. Every recommendation states the OBSERVATION it is based on (from the
 * user's own records) and the REASON, separately from the suggestion, and the user decides what to do with it.
 * Pure functions over the facts map from {@link CoachFacts} so they are easy to test.
 */
public final class RulesCoach {

    private RulesCoach() {
    }

    public record Rec(String kind, String title, String body, String observation, String reason, String link, String dedupeKey) {
    }

    public record Reply(String text, List<Map<String, String>> actions, String intent, boolean supportSuggested) {
    }

    @SuppressWarnings("unchecked")
    public static List<Rec> recommendations(Map<String, Object> f) {
        List<Rec> out = new ArrayList<>();
        String today = String.valueOf(f.get("today"));
        String week = String.valueOf(f.get("weekStart"));
        int minute = Db.intVal(f.get("localMinute"));
        int dow = Db.intVal(f.get("dayOfWeek"));

        Map<String, Object> plan = (Map<String, Object>) f.get("planToday");
        if ((plan == null || plan.get("committedAt") == null) && minute < 14 * 60) {
            out.add(new Rec("PLANNING", "Choose today's one most important outcome",
                    "Take three minutes: pick one outcome that would make today a good day, then at most three priorities.",
                    "There is no committed plan for today yet.",
                    "Deciding in advance what matters reduces the number of in-the-moment choices that distractions can win.",
                    "/planner", "plan:" + today));
        }

        Map<String, Object> focus = (Map<String, Object>) f.get("focus14");
        long sessions = Db.longVal(focus.get("sessions"));
        double avg = ((Number) focus.get("avgMinutes")).doubleValue();
        long focusMin = Db.longVal(focus.get("minutes"));
        long interruptions = Db.longVal(f.get("interruptions14"));
        double perHour = focusMin == 0 ? 0 : interruptions * 60.0 / focusMin;
        if (sessions >= 3 && avg > 0 && avg < 15) {
            out.add(new Rec("FOCUS", "Start with short sessions you can win",
                    "Use 15-minute sessions on one small, clearly defined task. Remove the most common distraction before you start. "
                            + "Once three sessions in a row feel easy, add five minutes.",
                    String.format(Locale.ROOT, "Your completed sessions averaged %.0f minutes over the last two weeks.", avg),
                    "Attention grows with practice. Sessions you can finish build confidence faster than long ones you abandon.",
                    "/focus", "short-sessions:" + week));
        } else if (focusMin >= 60 && perHour > 3) {
            out.add(new Rec("FOCUS", "Protect your sessions before you start",
                    "Before each session: silence notifications, close unrelated tabs, put the phone out of reach and write down "
                            + "anything you need to remember later instead of acting on it.",
                    String.format(Locale.ROOT, "You recorded about %.1f interruptions per focused hour in the last two weeks.", perHour),
                    "Each switch leaves part of your attention on the interruption, so fewer interruptions usually beat longer sessions.",
                    "/focus", "interruptions:" + week));
        }
        Map<String, Object> best = (Map<String, Object>) f.get("bestHour");
        if (best != null) {
            int hour = Db.intVal(best.get("hour"));
            out.add(new Rec("FOCUS", String.format(Locale.ROOT, "Your focus tends to go best around %02d:00", hour),
                    "Consider putting your most demanding task in that window and keeping easier work for other times.",
                    String.format(Locale.ROOT, "Most of your completed, well-rated focus time in the last 30 days started around %02d:00.", hour),
                    "Matching hard work to the time you usually focus well makes starting easier.",
                    "/planner", "best-hour:" + week));
        }

        List<Map<String, Object>> top = (List<Map<String, Object>>) f.get("topDistractions");
        if (!top.isEmpty() && Db.longVal(top.get(0).get("count")) >= 5) {
            Map<String, Object> d = top.get(0);
            String cat = (String) d.get("category");
            String label = (String) d.get("label");
            List<String> blocked = (List<String>) f.get("blockedSites");
            String body = switch (cat) {
                case "SOCIAL_MEDIA", "VIDEO", "BROWSING" -> blocked.isEmpty()
                        ? "Add the sites that pull you in to your distraction list and use the browser extension to block them during focus sessions."
                        : "Your distraction list exists - check that the sites that pull you in most are on it and that blocking is on during focus.";
                case "MESSAGING", "NOTIFICATION" -> "Turn notifications off during focus sessions and check messages at set times instead.";
                case "THOUGHT" -> "Keep a quick 'later' note: when a thought pops up, capture it in one line and return to the task.";
                case "FATIGUE" -> "Look at sleep and breaks before pushing harder - tired focus rarely works.";
                case "BOREDOM" -> "Make the first step of the task smaller and more concrete, or pair it with something you enjoy.";
                case "PEOPLE" -> "Agree on a visible signal or a focus time window with the people around you.";
                default -> "Try one change in your environment that removes this trigger before your next session.";
            };
            out.add(new Rec("DISTRACTION", "Reduce your most frequent distraction: " + label, body,
                    "\"" + label + "\" was recorded " + d.get("count") + " times in the last two weeks - your most common distraction.",
                    "Changing the environment is more reliable than relying on willpower in the moment.",
                    "/distractions", "distraction:" + cat + ":" + week));
        }

        for (Map<String, Object> h : (List<Map<String, Object>>) f.get("habits")) {
            HabitMath.Stats st = (HabitMath.Stats) h.get("stats");
            String title = (String) h.get("title");
            if (Boolean.TRUE.equals(h.get("missedYesterday")) && h.get("todayStatus") == null && Boolean.TRUE.equals(h.get("dueToday"))) {
                String recovery = (String) h.get("recoveryPlan");
                out.add(new Rec("HABIT", "Get back to \"" + title + "\" today",
                        recovery != null ? "Your own recovery plan: " + recovery
                                : "Do the smallest version today" + (h.get("minimumAction") != null ? " (" + h.get("minimumAction") + ")" : "") + ".",
                        "\"" + title + "\" was not done yesterday.",
                        "One missed day barely affects a habit; what matters is not letting a miss turn into a pattern.",
                        "/habits", "recover:" + h.get("id") + ":" + today));
            } else if (st.scheduled() >= 5 && st.consistency() < 50) {
                out.add(new Rec("HABIT", "Make \"" + title + "\" smaller for now",
                        h.get("minimumAction") != null ? "Commit only to the minimum version: " + h.get("minimumAction") + ". Grow it once it feels automatic."
                                : "Define a two-minute version of this habit and count that as a win for the next two weeks.",
                        "\"" + title + "\" was kept on " + st.consistency() + "% of scheduled days in the last 30 days.",
                        "A habit you do in a small form every day becomes automatic faster than a big one you skip.",
                        "/habits/" + h.get("id"), "shrink:" + h.get("id") + ":" + week));
            }
        }

        // Fresh-start effect (Dai, Milkman & Riis 2014): a new week or month is a natural moment to restart.
        boolean landmark = dow == 1 || Db.intVal(f.get("dayOfMonth")) == 1;
        for (Map<String, Object> h : (List<Map<String, Object>>) f.getOrDefault("lapsedHabits", List.of())) {
            if (landmark) {
                out.add(new Rec("HABIT", "A fresh start for \"" + h.get("title") + "\"",
                        "A new " + (dow == 1 ? "week" : "month") + " is a good moment to begin again - with the small version"
                                + (h.get("minimumAction") != null ? ": " + h.get("minimumAction") : "") + ".",
                        "\"" + h.get("title") + "\" has not been done in the last 7 days.",
                        "People find it easier to restart at natural new beginnings, like the start of a week or month.",
                        "/habits/" + h.get("id"), "fresh-start:" + h.get("id") + ":" + today));
            }
        }
        // Goldilocks zone: a habit that is now easy can grow a little (the user decides).
        for (Map<String, Object> h : (List<Map<String, Object>>) f.get("habits")) {
            HabitMath.Stats st = (HabitMath.Stats) h.get("stats");
            if ("BUILD".equals(h.get("kind")) && st.scheduled() >= 14 && st.consistency() >= 90) {
                out.add(new Rec("HABIT", "\"" + h.get("title") + "\" looks steady - step it up slightly?",
                        "If it feels easy, increase it a little (a few more minutes or one more step). If it still takes effort, keep it as it is.",
                        "\"" + h.get("title") + "\" was kept on " + st.consistency() + "% of scheduled days in the last 30 days.",
                        "Motivation tends to be highest when a task is just at the edge of what you can do - not too easy, not too hard.",
                        "/habits/" + h.get("id") + "/edit", "ramp:" + h.get("id") + ":" + week));
            }
        }
        // Troubleshooter (Fogg B = MAP): the same reason for missing, more than once.
        for (Map<String, Object> m : (List<Map<String, Object>>) f.getOrDefault("missPatterns", List.of())) {
            out.add(new Rec("HABIT", "Why \"" + m.get("title") + "\" keeps slipping",
                    com.momentum.habit.HabitService.troubleshoot((String) m.get("reason"), (String) m.get("minimumAction"), (String) m.get("motivation")),
                    "You marked \"" + label((String) m.get("reason")) + "\" as the reason " + m.get("count") + " times in the last two weeks.",
                    "When a habit doesn't happen, fixing the prompt or making it easier usually works better than trying to feel more motivated.",
                    "/habits/" + m.get("id"), "troubleshoot:" + m.get("id") + ":" + m.get("reason") + ":" + week));
        }
        if (Db.longVal(f.getOrDefault("reviewsDue", 0L)) > 0) {
            out.add(new Rec("LEARNING", "Spaced review due",
                    "Spend five minutes answering the module's checks from memory before looking anything up.",
                    f.get("reviewsDue") + " learning review" + (Db.longVal(f.get("reviewsDue")) > 1 ? "s are" : " is") + " due.",
                    "Recalling material at increasing intervals is one of the most reliable ways to remember it long term.",
                    "/academy", "reviews:" + today));
        }
        for (Map<String, Object> g : (List<Map<String, Object>>) f.getOrDefault("externalGoals", List.of())) {
            out.add(new Rec("GOAL", "Check the why behind \"" + g.get("title") + "\"",
                    "Would you still pursue it if nobody knew? If not, consider reshaping it into something you want for yourself - or letting it go.",
                    "You marked this goal's motivation as mostly external.",
                    "Goals people choose for their own reasons tend to be pursued longer than goals driven by pressure or other people's expectations.",
                    "/goals/" + g.get("id"), "external:" + g.get("id") + ":" + week));
        }
        Map<String, Object> ritual = (Map<String, Object>) f.get("ritual");
        if (ritual != null && Db.longVal(ritual.get("withRitual")) >= 5 && Db.longVal(ritual.get("withoutRitual")) >= 5
                && ritual.get("qualityWith") != null && ritual.get("qualityWithout") != null
                && ((Number) ritual.get("qualityWith")).doubleValue() - ((Number) ritual.get("qualityWithout")).doubleValue() >= 0.5) {
            out.add(new Rec("FOCUS", "Your pre-focus ritual seems to help",
                    "Keep doing the short checklist before sessions - it is working for you.",
                    String.format(Locale.ROOT, "Sessions with the ritual were rated %.1f on average vs %.1f without (last 30 days).",
                            ((Number) ritual.get("qualityWith")).doubleValue(), ((Number) ritual.get("qualityWithout")).doubleValue()),
                    "A consistent start routine works as a cue that settles the mind into work. This is your own data, not a general promise.",
                    "/focus", "ritual:" + week));
        }

        Map<String, Object> pva = (Map<String, Object>) f.get("planVsActual");
        long planned = Db.longVal(pva.get("planned"));
        long actual = Db.longVal(pva.get("actual"));
        if (Db.longVal(pva.get("days")) >= 3 && planned > 0 && actual * 2 < planned) {
            out.add(new Rec("PLANNING", "Plan closer to what you actually do",
                    String.format(Locale.ROOT, "Try planning about %d minutes of focus a day for the next week, then raise it.", Math.max(25, actual / Math.max(1, Db.longVal(pva.get("days"))) / 5 * 5 + 15)),
                    String.format(Locale.ROOT, "Over the last week you planned %d minutes of focus and completed %d.", planned, actual),
                    "Realistic plans you meet build momentum; plans you keep missing quietly teach you to ignore them.",
                    "/planner", "overplan:" + week));
        }

        Map<String, Object> l14 = (Map<String, Object>) f.get("learning14");
        long lm = Db.longVal(l14.get("minutes"));
        long passive = Db.longVal(l14.get("passive"));
        if (lm >= 120 && passive * 100 / lm > 60) {
            out.add(new Rec("LEARNING", "Swap some watching for doing",
                    "For your next session, close the video and try recalling the main points or solving one exercise from memory.",
                    "About " + (passive * 100 / lm) + "% of your learning time in the last two weeks was reading or watching.",
                    "Active recall and practice build usable skill; recognising something on screen is not the same as being able to do it.",
                    "/academy", "passive:" + week));
        }
        for (Map<String, Object> p : (List<Map<String, Object>>) f.get("stalePaths")) {
            out.add(new Rec("LEARNING", "Pick \"" + p.get("title") + "\" back up",
                    "Schedule one 25-minute session on the next step - just one, today or tomorrow.",
                    "No learning session was recorded for this path in the last 7 days.",
                    "Short, regular practice beats occasional long sessions for remembering what you learn.",
                    "/academy/paths/" + p.get("id"), "stale-path:" + p.get("id") + ":" + week));
        }

        if (Db.longVal(f.get("activeTopGoals")) > 3) {
            out.add(new Rec("GOAL", "Focus on fewer goals",
                    "Choose the two or three goals that matter most this quarter and pause the rest - they will still be there.",
                    "You have " + f.get("activeTopGoals") + " active top-level goals.",
                    "Spreading effort across many goals is one of the most common reasons none of them move.",
                    "/goals", "too-many-goals:" + week));
        }
        for (Map<String, Object> g : (List<Map<String, Object>>) f.get("goalsWithoutAction")) {
            out.add(new Rec("GOAL", "Give \"" + g.get("title") + "\" a next action",
                    "Add one concrete task, a milestone, a habit or a learning path that moves this goal forward.",
                    "This goal has no open task, milestone, habit, learning path or sub-goal.",
                    "Goals move when they are connected to something you can do on a specific day.",
                    "/goals/" + g.get("id"), "goal-action:" + g.get("id") + ":" + week));
        }

        if (Db.longVal(f.get("lateEntertainmentDays")) >= 3) {
            out.add(new Rec("REST", "Plan a wind-down before bed",
                    "Pick a stop time for screens and put something easy and pleasant after it (reading, a walk, a shower).",
                    "Entertainment was logged close to your bedtime on " + f.get("lateEntertainmentDays") + " of the last 7 days.",
                    "Late-night entertainment often eats into sleep, which makes the next day's focus harder. Entertainment itself is fine.",
                    "/time", "late-ent:" + week));
        }
        if (Db.longVal(f.get("focusHeavyDays")) >= 3) {
            out.add(new Rec("REST", "Schedule real rest",
                    "Put at least one lighter day or a few longer breaks into next week.",
                    "You logged more than 6 hours of focus on " + f.get("focusHeavyDays") + " of the last 7 days.",
                    "Sustained deep work needs recovery; pushing every day tends to lower quality.",
                    "/planner", "overwork:" + week));
        }
        for (Map<String, Object> p : (List<Map<String, Object>>) f.get("behaviorPlans")) {
            if (Db.longVal(p.get("replacements")) == 0) {
                out.add(new Rec("HABIT", "Add a replacement for \"" + p.get("behavior") + "\"",
                        "Write down one small action that meets the same need (rest, connection, a break) and try it at the next urge.",
                        "Your plan for this behaviour has no replacement yet.",
                        "Removing a behaviour leaves a gap; a replacement that meets the same need makes the change stick.",
                        "/behavior/" + p.get("id"), "replacement:" + p.get("id")));
            }
        }
        if ((dow >= 6 && !Boolean.TRUE.equals(f.get("weeklyReviewDone"))) || (dow == 1 && !Boolean.TRUE.equals(f.get("lastWeekReviewDone")))) {
            out.add(new Rec("REVIEW", "Do your weekly review",
                    "Fifteen minutes: look at the week's numbers, note wins and lessons, and choose next week's focus.",
                    dow == 1 ? "Last week has no weekly review yet." : "This week has no weekly review yet.",
                    "A regular review turns a busy week into lessons and keeps goals connected to daily work.",
                    "/review/weekly", "weekly:" + week + ":" + (dow == 1 ? "prev" : "cur")));
        }
        return out;
    }

    private static String label(String code) {
        return code == null ? "" : code.charAt(0) + code.substring(1).toLowerCase(Locale.ROOT).replace('_', ' ');
    }

    // ------------------------------------------------------------------ chat (rules mode)

    public static String intent(String message) {
        String m = message.toLowerCase(Locale.ROOT);
        if (BehaviorService.distressSignal(m)) {
            return "SUPPORT";
        }
        if (m.matches(".*(social media|facebook|instagram|tiktok|youtube|scroll|reels|phone|netflix|gaming|games?\\b|distract).*")) {
            return "DISTRACTION";
        }
        if (m.matches(".*(focus|concentrat|attention|deep work|can't sit|cannot sit).*")) {
            return "FOCUS";
        }
        if (m.matches(".*(procrastinat|avoid|lazy|motivat|can't start|cannot start|putting off).*")) {
            return "PROCRASTINATION";
        }
        if (m.matches(".*(habit|routine|every day|daily|consisten).*")) {
            return "HABIT";
        }
        if (m.matches(".*(learn|skill|developer|programm|java|python|course|study|career).*")) {
            return "LEARNING";
        }
        if (m.matches(".*(plan|today|tomorrow|schedule|priorit).*")) {
            return "PLAN";
        }
        if (m.matches(".*(tired|exhaust|burn|sleep|overwhelm|stress).*")) {
            return "ENERGY";
        }
        if (m.matches(".*(goal|purpose|direction|vision|future).*")) {
            return "GOAL";
        }
        if (m.matches(".*(review|progress|how am i|how did i|week).*")) {
            return "REVIEW";
        }
        return "GENERAL";
    }

    @SuppressWarnings("unchecked")
    public static Reply reply(String message, Map<String, Object> f) {
        String intent = intent(message);
        Map<String, Object> focus = (Map<String, Object>) f.get("focus14");
        double avg = ((Number) focus.get("avgMinutes")).doubleValue();
        long focusMin = Db.longVal(focus.get("minutes"));
        long sessions = Db.longVal(focus.get("sessions"));
        List<Map<String, Object>> top = (List<Map<String, Object>>) f.get("topDistractions");
        String topLabel = top.isEmpty() ? null : (String) top.get(0).get("label");
        StringBuilder t = new StringBuilder();
        List<Map<String, String>> actions = new ArrayList<>();
        boolean support = false;
        switch (intent) {
            case "SUPPORT" -> {
                support = true;
                t.append(BehaviorService.SUPPORT_MESSAGE).append("\n\n")
                        .append("If you are in immediate danger or thinking about harming yourself, please contact your local emergency number "
                                + "or a crisis line right now.\n\nWhen you feel ready, we can also look at one small, practical step together.");
            }
            case "FOCUS" -> {
                t.append("What your records show: ");
                t.append(sessions == 0 ? "no focus sessions in the last two weeks yet, so let's start small."
                        : String.format(Locale.ROOT, "%d sessions in the last two weeks, averaging %.0f minutes, %d interruptions recorded.",
                        sessions, avg, Db.longVal(f.get("interruptions14"))));
                if (topLabel != null) {
                    t.append(" Your most common distraction is \"").append(topLabel).append("\".");
                }
                int start = avg > 0 && avg < 20 ? 15 : sessions == 0 ? 15 : 25;
                t.append("\n\nA realistic next step:\n")
                        .append("1. Pick ONE small, concrete task (e.g. \"write the function that validates the form\", not \"work on the project\").\n")
                        .append("2. Before starting: notifications off, phone in another room, only the tabs you need.\n")
                        .append("3. Run a ").append(start).append("-minute session. When your mind wanders, tap \"Distracted\", note it, and return.\n")
                        .append("4. Repeat for five days. If three sessions in a row feel easy, add five minutes.\n\n")
                        .append("Want to make it an experiment? I can compare your average session length before and after.");
                actions.add(Map.of("label", "Start a " + start + "-minute session", "link", "/focus?minutes=" + start));
                actions.add(Map.of("label", "Start a focus experiment", "link", "/coach?experiment=FOCUS_MINUTES"));
            }
            case "DISTRACTION" -> {
                long ent = Db.longVal(f.get("entertainment7"));
                t.append("What your records show: ");
                t.append(topLabel == null ? "no distractions recorded yet - capturing them for a few days is the best first step."
                        : "your most common recorded distraction is \"" + topLabel + "\" (" + top.get(0).get("count") + " times in two weeks).");
                if (ent > 0) {
                    t.append(" Entertainment logged in the last 7 days: ").append(ent / 60).append(" h ").append(ent % 60).append(" min.");
                }
                t.append("\n\nLet's look at the pattern rather than blaming yourself:\n")
                        .append("- When does it happen? (time, place, after what)\n")
                        .append("- What does it give you? (rest, connection, escape from a hard task?)\n")
                        .append("- What smaller thing could meet that same need?\n\n")
                        .append("Practical changes that usually help: log out or move the app off your home screen, put the sites on your "
                                + "distraction list (the browser extension can block them during focus), and decide a time window when it is fine to use them.");
                actions.add(Map.of("label", "Create a behaviour plan", "link", "/behavior/new"));
                actions.add(Map.of("label", "Edit my distraction list", "link", "/distractions"));
            }
            case "PROCRASTINATION" -> {
                t.append("Procrastination is usually about the feeling a task gives you, not about laziness. Try this:\n")
                        .append("1. Name the task and the feeling (boring? unclear? afraid it won't be good?).\n")
                        .append("2. Shrink the first step until it takes two minutes - open the file, write one sentence.\n")
                        .append("3. Start a short focus session just for that step. Momentum usually follows.\n");
                if (f.get("planToday") == null) {
                    t.append("\nYou have no plan for today yet - choosing one main outcome is a good place to begin.");
                    actions.add(Map.of("label", "Plan today", "link", "/planner"));
                }
                actions.add(Map.of("label", "Start a 10-minute session", "link", "/focus?minutes=10"));
            }
            case "HABIT" -> {
                List<Map<String, Object>> hs = (List<Map<String, Object>>) f.get("habits");
                if (hs.isEmpty()) {
                    t.append("You don't have any habits yet. Start with one, attach it to something you already do every day "
                            + "(\"After I finish breakfast, I will read for 10 minutes\") and define a two-minute version for hard days.");
                } else {
                    t.append("Your habits over the last 30 days:\n");
                    for (Map<String, Object> h : hs) {
                        HabitMath.Stats st = (HabitMath.Stats) h.get("stats");
                        t.append("- ").append(h.get("title")).append(": kept ").append(st.consistency()).append("% of scheduled days");
                        if (st.recoveryRate() != null) {
                            t.append(", recovered after ").append(st.recoveryRate()).append("% of misses");
                        }
                        t.append(".\n");
                    }
                    t.append("\nFor any habit under about 50%, shrink it to its minimum version and anchor it right after an existing routine. "
                            + "A missed day is normal - the goal is just not to miss twice in a row.");
                }
                actions.add(Map.of("label", "Open habits", "link", "/habits"));
            }
            case "LEARNING" -> {
                List<Map<String, Object>> paths = (List<Map<String, Object>>) f.get("activePaths");
                if (paths.isEmpty()) {
                    t.append("Let's turn the skill into a plan: choose a roadmap in the Academy, rate your current level honestly, set a target "
                            + "level and a realistic weekly time. Each module mixes lessons, exercises and a project; your level only goes up "
                            + "when you pass a module check - not from hours watched.");
                    actions.add(Map.of("label", "Browse skill roadmaps", "link", "/academy"));
                } else {
                    Map<String, Object> l14 = (Map<String, Object>) f.get("learning14");
                    t.append("You are working on ").append(paths.stream().map(p -> "\"" + p.get("title") + "\"").reduce((a, b) -> a + ", " + b).orElse(""))
                            .append(". Learning logged in the last two weeks: ").append(Db.longVal(l14.get("minutes"))).append(" minutes.\n\n")
                            .append("To build real skill: practise more than you watch, build the module projects, explain concepts out loud, "
                                    + "and take the module check when you think you're ready.");
                    actions.add(Map.of("label", "Open my learning path", "link", "/academy/paths/" + paths.get(0).get("id")));
                }
            }
            case "PLAN" -> {
                t.append("A simple daily plan:\n1. One most important outcome.\n2. Up to three priorities.\n3. Focus time that fits what you "
                        + "actually managed recently");
                Map<String, Object> pva = (Map<String, Object>) f.get("planVsActual");
                long days = Db.longVal(pva.get("days"));
                if (days > 0) {
                    t.append(" (you completed about ").append(Db.longVal(pva.get("actual")) / days).append(" focus minutes per planned day last week)");
                }
                t.append(".\n4. Breaks and personal time - they are part of the plan, not a failure of it.");
                actions.add(Map.of("label", "Open the planner", "link", "/planner"));
            }
            case "ENERGY" -> {
                t.append("Low energy changes what is realistic. Today, consider: a lighter plan with one priority, a short walk or break between "
                        + "sessions, and protecting your sleep window tonight.");
                if (Db.longVal(f.get("focusHeavyDays")) >= 3) {
                    t.append(" Your records show several very long focus days this week - rest is productive too.");
                }
                actions.add(Map.of("label", "Adjust today's plan", "link", "/planner"));
            }
            case "GOAL" -> {
                t.append("Good goals connect a direction to things you can do this week. Start from a vision, pick at most three active goals, "
                        + "break each into milestones, and link a task, habit or learning path to each so there is always a next action.");
                if (Db.longVal(f.get("activeTopGoals")) > 3) {
                    t.append(" You currently have ").append(f.get("activeTopGoals")).append(" active top-level goals - consider pausing some.");
                }
                actions.add(Map.of("label", "Open goals", "link", "/goals"));
            }
            case "REVIEW" -> {
                t.append(String.format(Locale.ROOT, "Last two weeks: %d minutes of focus across %d sessions", focusMin, sessions));
                if (topLabel != null) {
                    t.append(", most common distraction \"").append(topLabel).append("\"");
                }
                t.append(". The weekly review shows the full picture and compares it with the week before.");
                actions.add(Map.of("label", "Open weekly review", "link", "/review/weekly"));
            }
            default -> {
                t.append("I can help with focus, distractions, habits, planning, goals, learning a skill or reviewing your progress. "
                        + "Tell me what you are struggling with, for example \"I can't focus for more than 10 minutes\" or "
                        + "\"I waste too much time on YouTube at night\".");
            }
        }
        t.append("\n\n(Rules-based coach: suggestions come from your own records and general behaviour-change principles.)");
        return new Reply(t.toString(), actions, intent, support);
    }
}
