import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { errorMessage, http } from "@/lib/api";
import { isoDate } from "@/lib/format";
import type { Task } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/misc";

/** Is the keyboard currently inside something editable? (then single-key shortcuts must stay quiet) */
function typing(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null;
  return !!t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));
}

/**
 * Capture a thought in two seconds and get back to what you were doing: it lands in your task list, to be sorted
 * later (GTD-style capture; Powerful Focus day 5 on internal distractions). Opens with the "+" button or the N key.
 */
export function QuickCapture() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [today, setToday] = useState(false);
  const [saving, setSaving] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "n" && !e.ctrlKey && !e.metaKey && !e.altKey && !typing(e)) {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const text = title.trim();
    if (!text) return;
    setSaving(true);
    try {
      await http.post<Task>("/tasks", { title: text.slice(0, 200), priority: 2, scheduledDate: today ? isoDate() : null });
      void qc.invalidateQueries({ queryKey: ["tasks"] });
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
      void qc.invalidateQueries({ queryKey: ["plan"] });
      toast.success(today ? "Added to today" : "Saved to your task list");
      setTitle("");
      setOpen(false);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)} aria-keyshortcuts="N" title="Capture a task or thought (N)">
        <Plus /> <span className="hidden sm:inline">Capture</span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent sheet onOpenAutoFocus={(e) => { e.preventDefault(); input.current?.focus(); }}>
          <DialogHeader>
            <DialogTitle>Capture it, then let it go</DialogTitle>
            <DialogDescription>It goes to your task list. You'll sort it later, not now.</DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="space-y-4 px-5 pb-5">
            <Input ref={input} value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Reply to Rafi about the invoice" aria-label="What's on your mind?" />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex cursor-pointer items-center gap-2 text-sm text-muted">
                <Switch checked={today} onCheckedChange={setToday} aria-label="Plan it for today" /> For today
              </label>
              <Button type="submit" variant="accent" loading={saving} disabled={!title.trim()}>
                Save
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
