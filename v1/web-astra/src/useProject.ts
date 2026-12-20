import { useEffect, useState, useRef } from "react";
import { type Project } from "./model";
import { sample } from "./project";
import { api, notice } from "./ui";
const recent = "astra:recent";
export function useProject() {
  const [p, set] = useState(sample),
    [status, mark] = useState("Sample"),
    [ready, loaded] = useState(false);
  const history = useRef<Project[]>([]),
    future = useRef<Project[]>([]),
    saved = useRef<Project>(p),
    queue = useRef(Promise.resolve()),
    current = useRef(p),
    lastEdit = useRef(0);
  const known = useRef(new Set<string>());
  current.current = p;
  useEffect(() => {
    const id = localStorage.getItem(recent);
    if (!id) {
      loaded(true);
      return;
    }
    api<Project>("projects/" + id)
      .then((doc) => {
        known.current.add(doc.id);
        saved.current = doc;
        set(doc);
        mark("Saved");
      })
      .catch(() =>
        notice("Could not reopen the last project. Showing the sample."),
      )
      .finally(() => loaded(true));
  }, []);
  function save(doc = p) {
    mark("Saving…");
    const task = async () => {
      if (!known.current.has(doc.id)) {
        await api("projects", doc);
        known.current.add(doc.id);
      } else await api("projects/" + doc.id, doc, "PUT");
      if (current.current.id === doc.id) {
        saved.current = doc;
        localStorage.setItem(recent, doc.id);
        if (current.current === doc) mark("Saved");
      }
    };
    queue.current = queue.current
      .catch(() => {})
      .then(task)
      .catch((e) => {
        mark("Save failed");
        notice(e);
        throw e;
      });
    return queue.current;
  }
  useEffect(() => {
    if (!ready || saved.current === p) return;
    mark("Unsaved");
    const timer = setTimeout(() => save(p).catch(() => {}), 650);
    const warn = (e: BeforeUnloadEvent) => {
      if (current.current !== saved.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("beforeunload", warn);
    };
  }, [p, ready]);
  function edit(doc: Project, group = false) {
    if (!ready) return;
    if (!group || Date.now() - lastEdit.current > 480)
      history.current = [...history.current.slice(-59), p];
    future.current = [];
    lastEdit.current = group ? Date.now() : 0;
    set(doc);
  }
  function undo(back = true) {
    const from = back ? history : future,
      to = back ? future : history,
      doc = from.current.pop();
    if (doc) {
      to.current.push(p);
      set(doc);
      lastEdit.current = 0;
    }
  }
  async function open(doc: Project, exists: boolean) {
    if (saved.current !== p) await save();
    if (exists) {
      known.current.add(doc.id);
      saved.current = doc;
      localStorage.setItem(recent, doc.id);
      mark("Saved");
    } else {
      localStorage.removeItem(recent);
      mark("New project");
    }
    history.current = [];
    future.current = [];
    current.current = doc;
    set(doc);
  }
  return {
    p,
    ready,
    edit,
    undo,
    canUndo: !!history.current.length,
    canRedo: !!future.current.length,
    save,
    status,
    open,
  };
}
