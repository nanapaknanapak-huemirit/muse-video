import plugin from "@opencode/plugin";
import {
  DEFAULT_EXPORT_DIR,
  diffNewClips,
  formatClipSummary,
  matchOpenInApp,
  mergeSeen,
  normalizeSeen,
  parseGuiClip,
  parseGuiOptions,
  playerDisplayName,
  processSpecForClip,
  sidecarToMp4Name,
  type GuiClip,
} from "./gui-lib.ts";

export default plugin.defineWindow((ctx) => {
  const Workspace = ctx.GetService("Workspace");
  const System = ctx.GetService("System");
  const Toast = ctx.GetService("Toast");
  const Store = ctx.GetService("Store");
  const Process = ctx.GetService("Process");

  const options = parseGuiOptions(ctx.options);
  const seenStore = Store.Value<string[]>("seen-clip-ids", []);

  let scanning = false;
  let rescan = false;
  let debounce: any = null;
  let watcher: any = null;

  function spawnPlayer(clip: GuiClip) {
    const spec = processSpecForClip(clip.path, options.player);
    if (!spec) return;
    try {
      const handle = Process.Spawn(spec);
      handle.Exited.Connect((exit: { error?: string }) => {
        if (!exit || !exit.error) return;
        Toast.Error("Could not open Muse Video clip", exit.error);
      });
    } catch (error) {
      Toast.Error("Could not open Muse Video clip", error instanceof Error ? error.message : String(error));
    }
  }

  function openClip(clip: GuiClip) {
    try {
      const apps = Workspace.OpenInApps();
      const app = matchOpenInApp(Array.isArray(apps) ? apps : [], options.player);
      if (app) {
        Workspace.OpenIn(app.id, clip.relativePath);
        return;
      }
      let opened = false;
      try {
        opened = System.OpenPath(clip.relativePath) === true;
      } catch {
        opened = false;
      }
      if (!opened) spawnPlayer(clip);
    } catch (error) {
      Toast.Error("Could not open Muse Video clip", error instanceof Error ? error.message : String(error));
    }
  }

  function notify(clip: GuiClip) {
    if (!options.notify) return;
    Toast.Show({
      title: "Muse Video clip ready",
      description: `${clip.file}\n${formatClipSummary(clip)}`,
      variant: "success",
      duration: 12,
      actions: [
        { label: `Open in ${playerDisplayName(options.player)}`, run: () => openClip(clip) },
        { label: "Show in folder", run: () => System.Reveal(clip.path) },
        { label: "Copy path", run: () => System.CopyText(clip.path) },
      ],
    });
  }

  async function scan(initial: boolean) {
    if (scanning) {
      rescan = true;
      return;
    }
    scanning = true;
    try {
      let entries: Array<{ name: string; path: string; isDir: boolean }> = [];
      try {
        const listed = await Workspace.ListDirAsync(DEFAULT_EXPORT_DIR);
        if (Array.isArray(listed)) entries = listed;
      } catch {
        entries = [];
      }

      const files = new Set(entries.filter((entry) => !entry.isDir).map((entry) => entry.name));
      const sidecars = entries.filter((entry) => !entry.isDir && entry.name.toLowerCase().endsWith(".json"));
      const clips: GuiClip[] = [];

      for (const entry of sidecars) {
        const mp4Name = sidecarToMp4Name(entry.name);
        if (!mp4Name || !files.has(mp4Name)) continue;
        try {
          const result = await Workspace.ReadFileAsync(entry.path);
          if (!result || !result.text) continue;
          const clip = parseGuiClip(result.text, mp4Name);
          if (clip) clips.push(clip);
        } catch {
          // The sidecar may still be mid-write; a later scan picks it up.
        }
      }

      const seen = normalizeSeen(seenStore.Get());
      if (initial && seen.length === 0 && !options.openExistingOnStart) {
        if (clips.length > 0) {
          seenStore.Set(mergeSeen(seen, clips.map((clip) => clip.id), options.maxSeen));
        }
        return;
      }

      const current = normalizeSeen(seenStore.Get());
      const fresh = diffNewClips(current, clips);
      if (fresh.length === 0) return;

      seenStore.Set(mergeSeen(current, fresh.map((clip) => clip.id), options.maxSeen));
      for (const clip of fresh) notify(clip);
      if (options.autoOpen) openClip(fresh[0]);
    } finally {
      scanning = false;
      if (rescan) {
        rescan = false;
        scheduleScan();
      }
    }
  }

  function scheduleScan() {
    if (debounce) debounce.cancel();
    debounce = task.delay(0.35, () => {
      debounce = null;
      task.spawn(() => scan(false));
    });
  }

  function ensureWatcher() {
    if (watcher) return;
    try {
      watcher = Workspace.WatchPath(DEFAULT_EXPORT_DIR);
      watcher.Changed.Connect(() => scheduleScan());
    } catch {
      watcher = null;
      task.delay(2, () => {
        ensureWatcher();
        task.spawn(() => scan(false));
      });
    }
  }

  task.spawn(async () => {
    await scan(true);
    ensureWatcher();
  });
});
