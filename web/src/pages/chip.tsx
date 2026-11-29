import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import {
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import "./chip.scss";

import { isErr, Ok } from "@davidsouther/jiffies/result.ts";
import { makeVisualizationsWithId } from "@nand2tetris/components/chips/visualizations.js";
import { Clockface } from "@nand2tetris/components/clockface.js";
import {
  FullPinout,
  PinContext,
  PinResetDispatcher,
} from "@nand2tetris/components/pinout.js";
import { useStateInitializer } from "@nand2tetris/components/react.js";
import { BaseContext } from "@nand2tetris/components/stores/base.context.js";
import { hasBuiltinChip } from "@nand2tetris/simulator/chip/builtins/index.js";
import { HDL } from "@nand2tetris/simulator/languages/hdl.js";
import { Timer } from "@nand2tetris/simulator/timer.js";
import { AppContext } from "../App.context";
import { registerCustomChip, resetCustomChips } from "../languages/hdl";
import { reloadHdlLanguage } from "../languages/loader";
import { PageContext } from "../Page.context";
import { Editor } from "../shell/editor";
import { Accordian, Panel } from "../shell/panel";
import { TestPanel } from "../shell/test_panel";
import { zip } from "../shell/zip";

interface CompileInput {
  hdl: string;
  tst: string;
  cmp: string;
  tstDir: string;
}

interface LocalSource {
  path: string;
  revision: string;
  value: string;
  dirty: boolean;
}

const localEndpoint = `${import.meta.env.BASE_URL}api/seminar`;
const syncedAt = (message: string) =>
  `${message} ${new Date().toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`;

export const Chip = () => {
  const { setStatus, localFsRoot } = useContext(BaseContext);
  const { stores, setTool } = useContext(PageContext);
  const { tracking, filePicker } = useContext(AppContext);
  const { state, actions, dispatch } = stores.chip;

  const [hdl, setHdl] = useStateInitializer(state.files.hdl);
  const [localHdl, setLocalHdl] = useState("");
  const [localEditorVersion, setLocalEditorVersion] = useState(0);
  const [tst, setTst] = useStateInitializer(state.files.tst);
  const [cmp, setCmp] = useStateInitializer(state.files.cmp);
  const [out, setOut] = useStateInitializer(state.files.out);
  const [tstDir, setTstDir] = useStateInitializer(state.dir);
  const [tstPath, setTstPath] = useState<string>();
  const [localSession, setLocalSession] = useState<{
    token: string;
    files: { path: string }[];
  }>();
  const [localStatus, setLocalStatus] = useState("");
  const localSources = useRef(new Map<string, LocalSource>());
  const localSaving = useRef(new Map<string, Promise<boolean>>());
  const localTimers = useRef(new Map<string, number>());
  const localGeneration = useRef(0);
  const localActivePath = useRef("");

  useEffect(() => {
    if (localFsRoot) {
      setLocalSession(undefined);
      return;
    }
    fetch(`${localEndpoint}/session`, { cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error("Local seminar server unavailable");
        return response.json();
      })
      .then(setLocalSession)
      .catch(() => setLocalSession(undefined));
  }, [localFsRoot]);

  useEffect(() => {
    if (tstPath) {
      setTstDir(tstPath?.split("/").slice(0, -1).join("/"));
    }
  }, [tstPath]);

  useEffect(() => {
    if (!tstDir) return;
    // Guard against race conditions when changing project
    let active = true;

    const scanAndRegister = async () => {
      const files = await actions.getProjectFiles();
      let changed = resetCustomChips();

      for (const file of files) {
        const chipNameFromPath = file.name
          .split("/")
          .pop()
          ?.replace(".hdl", "");

        if (chipNameFromPath && hasBuiltinChip(chipNameFromPath)) {
          continue;
        }

        const content = await file.content;
        const parsed = HDL.parse(content);
        if (isErr(parsed)) {
          continue;
        }

        const hdl = Ok(parsed);
        const chipName = hdl.name.value;

        if (hasBuiltinChip(chipName)) {
          continue;
        }

        const ins = hdl.ins.map(({ pin }: { pin: string }) => pin.toString());
        const outs = hdl.outs.map(({ pin }: { pin: string }) => pin.toString());

        const pins = [...ins, ...outs];
        const signature = `${chipName}(${pins.map((p) => `${p}= `).join(", ")});`;

        if (registerCustomChip(chipName, signature)) {
          changed = true;
        }
      }

      if (changed && active) {
        reloadHdlLanguage();
      }
    };

    scanAndRegister();

    // Cleanup function
    return () => {
      active = false;
    };
  }, [tstDir, actions]);

  useEffect(() => {
    setTool("chip");
  }, [setTool]);

  useEffect(() => {
    tracking.trackPage("/chip");
  }, [tracking]);

  useEffect(() => {
    tracking.trackEvent("action", "setProject", state.controls.project);
    tracking.trackEvent("action", "setChip", state.controls.chipName);
  }, []);

  const doEval = useCallback(() => {
    actions.eval();
    tracking.trackEvent("action", "eval");
  }, [actions, tracking]);

  const compile = useRef<(files?: Partial<CompileInput>) => void>(
    () => undefined,
  );
  compile.current = async (files: Partial<CompileInput> = {}) => {
    const hdlToCompile = state.controls.usingBuiltin
      ? files.hdl
      : (files.hdl ?? (localActivePath.current ? localHdl : hdl));
    await actions.updateFiles({
      hdl: hdlToCompile,
      tst: files.tst ?? tst,
      cmp: files.cmp ?? cmp,
      tstPath: files.tstDir ?? tstDir,
    });
  };

  const localPath = localSession?.files.find(
    ({ path }) =>
      path ===
      `seminar/lesson-${Number(state.controls.project)}/${state.controls.chipName}/${state.controls.chipName}.hdl`,
  )?.path;
  localActivePath.current = localPath ?? "";

  const applyLocal = useCallback(
    (source: string) => {
      setLocalHdl(source);
      setLocalEditorVersion((version) => version + 1);
      void actions.saveChip(source);
      void compile.current({ hdl: source });
    },
    [actions],
  );

  const acceptDisk = useCallback(
    (
      path: string,
      disk: { content: string; revision: string },
      message: string,
    ) => {
      window.clearTimeout(localTimers.current.get(path));
      localTimers.current.delete(path);
      localSources.current.set(path, {
        path,
        revision: disk.revision,
        value: disk.content,
        dirty: false,
      });
      if (localActivePath.current === path) {
        applyLocal(disk.content);
        setLocalStatus(syncedAt(message));
      }
    },
    [applyLocal],
  );

  const saveLocal = useCallback(
    (path: string): Promise<boolean> => {
      if (!localSession) return Promise.resolve(true);
      window.clearTimeout(localTimers.current.get(path));
      localTimers.current.delete(path);
      const running = localSaving.current.get(path);
      if (running) return running;
      const persist = async () => {
        const source = localSources.current.get(path);
        if (!source) return true;
        while (source.dirty) {
          const value = source.value;
          const revision = source.revision;
          if (localActivePath.current === path)
            setLocalStatus("ディスクへ保存中");
          try {
            const response = await fetch(`${localEndpoint}/file`, {
              method: "PUT",
              headers: {
                "Content-Type": "application/json",
                "X-Seminar-Token": localSession.token,
              },
              body: JSON.stringify({ path, content: value, revision }),
            });
            if (response.status === 409) {
              const latest = await fetch(
                `${localEndpoint}/file?path=${encodeURIComponent(path)}`,
                { cache: "no-store" },
              );
              if (!latest.ok) throw new Error(`HTTP ${latest.status}`);
              acceptDisk(path, await latest.json(), "競合: ディスク版を優先");
              return false;
            }
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const saved = (await response.json()) as { revision: string };
            source.revision = saved.revision;
            source.dirty = source.value !== value;
            if (!source.dirty && localActivePath.current === path)
              setLocalStatus(syncedAt("保存済み"));
          } catch {
            if (localActivePath.current === path)
              setLocalStatus("保存失敗: 接続を確認して再試行してください");
            return false;
          }
        }
        return true;
      };
      const pending = persist().finally(() => localSaving.current.delete(path));
      localSaving.current.set(path, pending);
      return pending;
    },
    [localSession, acceptDisk],
  );

  const loadLocal = useCallback(
    async (path: string) => {
      const generation = ++localGeneration.current;
      try {
        const response = await fetch(
          `${localEndpoint}/file?path=${encodeURIComponent(path)}`,
          { cache: "no-store" },
        );
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const disk = (await response.json()) as {
          content: string;
          revision: string;
        };
        if (
          generation !== localGeneration.current ||
          localActivePath.current !== path
        )
          return;
        const source = localSources.current.get(path);
        if (source && source.revision !== disk.revision) {
          acceptDisk(
            path,
            disk,
            source.dirty ? "競合: ディスク版を優先" : "外部変更を反映",
          );
          return;
        }
        if (source?.dirty) {
          applyLocal(source.value);
          setLocalStatus("未保存");
          window.clearTimeout(localTimers.current.get(path));
          localTimers.current.set(
            path,
            window.setTimeout(() => {
              void saveLocal(path);
            }, 600),
          );
          return;
        }
        acceptDisk(path, disk, "同期済み");
      } catch {
        if (generation === localGeneration.current)
          setLocalStatus("読み込み失敗: 接続を確認してください");
      }
    },
    [applyLocal, saveLocal, acceptDisk],
  );

  useEffect(() => {
    if (!localPath) return;
    setLocalStatus("ディスクから読み込み中");
    void loadLocal(localPath);
    return () => {
      ++localGeneration.current;
    };
  }, [localPath, loadLocal]);

  useEffect(() => {
    if (!localPath) return;
    let active = true;
    const poll = async () => {
      if (
        !active ||
        document.visibilityState === "hidden" ||
        localSaving.current.has(localPath)
      )
        return;
      try {
        const response = await fetch(
          `${localEndpoint}/file?path=${encodeURIComponent(localPath)}`,
          { cache: "no-store" },
        );
        if (!response.ok) throw new Error();
        const disk = (await response.json()) as {
          content: string;
          revision: string;
        };
        const source = localSources.current.get(localPath);
        if (
          !active ||
          localActivePath.current !== localPath ||
          !source ||
          source.revision === disk.revision
        )
          return;
        acceptDisk(
          localPath,
          disk,
          source.dirty ? "競合: ディスク版を優先" : "外部変更を反映",
        );
      } catch {
        if (active) setLocalStatus("同期失敗: 接続を確認してください");
      }
    };
    const timer = window.setInterval(() => {
      void poll();
    }, 3000);
    const onFocus = () => {
      void poll();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [localPath, acceptDisk]);

  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if ([...localSources.current.values()].some((source) => source.dirty))
        event.preventDefault();
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, []);

  useEffect(() => {
    compile.current({ tst, cmp, tstDir });
    actions.reset();
  }, [tst, cmp, tstDir]);

  const runner = useRef<Timer | undefined>(undefined);
  useEffect(() => {
    runner.current = new (class ChipTimer extends Timer {
      async reset(): Promise<void> {
        await compile.current();
        await actions.reset();
      }

      override finishFrame(): void {
        super.finishFrame();
        dispatch.current({ action: "updateTestStep" });
      }

      async tick(): Promise<boolean> {
        return await actions.stepTest();
      }

      toggle(): void {
        dispatch.current({ action: "updateTestStep" });
      }
    })();

    return () => {
      runner.current?.stop();
    };
  }, [compile, actions, dispatch]);

  const clockActions = useMemo(
    () => ({
      toggle() {
        actions.clock();
        tracking.trackEvent("action", "toggleClock");
      },
      reset() {
        tracking.trackEvent("action", "resetClock");
        actions.reset();
      },
    }),
    [actions],
  );

  const toggleUseBuiltin = () => {
    actions.toggleBuiltin();
    pinResetDispatcher.reset();
  };

  const loadFile = async () => {
    const path = await filePicker.select({ suffix: "hdl" });
    actions.loadChip(path.path);
  };

  const downloadRef = useRef<HTMLAnchorElement>(null);

  const downloadProject = async () => {
    if (!downloadRef.current) {
      return;
    }

    const files = await actions.getProjectFiles();
    const url = await zip(files);
    downloadRef.current.href = url;
    downloadRef.current.download = `${state.controls.project}`;
    downloadRef.current.click();

    URL.revokeObjectURL(url);
  };

  const selectors = (
    <>
      <fieldset
        role="group"
        data-tooltip={t`Open an HDL file using this menu`}
        data-placement="bottom"
      >
        <select
          value={state.controls.project}
          onChange={({ target: { value } }) => {
            actions.setProject(value);
          }}
          data-testid="project-picker"
        >
          {state.controls.projects.map((project) => (
            <option key={project} value={project}>
              {`Project ${project.replace(/^0/, "")}`}
            </option>
          ))}
        </select>
        <select
          value={state.controls.chipName}
          onChange={({ target: { value } }) => {
            if (value != "") {
              let path = `/${state.controls.project}/${value}.hdl`;
              if (!localFsRoot) {
                path = `/projects${path}`;
              }
              actions.loadChip(path);
            }
          }}
          data-testid="chip-picker"
        >
          {state.controls.chipName == "" && <option></option>}
          {state.controls.chips.map((chip) => (
            <option key={chip} value={chip}>
              {chip}
            </option>
          ))}
        </select>
      </fieldset>
    </>
  );
  const hdlPanel = (
    <Panel
      className="_hdl_panel"
      isEditorPanel={true}
      header={
        <>
          <div tabIndex={0}>HDL</div>
          <label
            title="組み込み部品を表示します。オンの間は HDL を編集できません。"
            style={{
              visibility: hasBuiltinChip(state.controls.chipName)
                ? "visible"
                : "hidden",
            }}
          >
            <input
              type="checkbox"
              role="switch"
              checked={state.controls.usingBuiltin}
              onChange={toggleUseBuiltin}
            />
            <Trans>Builtin</Trans>
          </label>
          <div style={{ width: "30px" }}></div>
          <div className="flex-4">{selectors}</div>
          <fieldset role="group">
            <button
              data-tooltip={t`Open an HDL file directly`}
              data-placement="bottom"
              onClick={loadFile}
            >
              📂
            </button>
            <a ref={downloadRef} style={{ display: "none" }} />
            <button
              onClick={downloadProject}
              data-tooltip={t`Download .hdl files`}
              data-placement="left"
            >
              ⬇️
            </button>
          </fieldset>
        </>
      }
    >
      {localPath && (
        <div className="local-sync-banner">
          <span
            role="status"
            aria-live="polite"
            data-testid="local-sync-status"
            title={localPath}
          >
            ローカル同期 · {localStatus}
          </span>
          <button
            type="button"
            onClick={() => {
              void saveLocal(localPath);
            }}
            disabled={!localSources.current.get(localPath)?.dirty}
          >
            保存
          </button>
        </div>
      )}
      <Editor
        key={localPath ? `${localPath}:${localEditorVersion}` : undefined}
        className="flex-1"
        value={localPath ? localHdl : hdl}
        error={state.controls.error}
        onChange={async (source, event) => {
          if (localPath) {
            if (event?.isFlush) return;
            const local = localSources.current.get(localPath);
            if (!local || local.value === source) return;
            setLocalHdl(source);
          } else setHdl(source);
          if (!state.controls.usingBuiltin) {
            actions.saveChip(source);
            if (localPath) {
              const local = localSources.current.get(localPath);
              if (local && local.value !== source) {
                local.value = source;
                local.dirty = true;
                setLocalStatus("未保存");
                window.clearTimeout(localTimers.current.get(localPath));
                localTimers.current.set(
                  localPath,
                  window.setTimeout(() => {
                    void saveLocal(localPath);
                  }, 600),
                );
              }
            }
          }
          compile.current(state.controls.usingBuiltin ? {} : { hdl: source });
        }}
        grammar={HDL.parser}
        language={"hdl"}
        path={`${state.controls.project}/${state.controls.chipName}.hdl`}
        disabled={
          state.controls.usingBuiltin ||
          state.controls.chipName == "" ||
          Boolean(localPath && !localSources.current.has(localPath))
        }
      />
    </Panel>
  );

  const [inputValid, setInputValid] = useState(true);

  const showCannotTestError = () => {
    setStatus(t`Cannot test a chip that has syntax errors`);
  };

  const evalIfCan = () => {
    if (state.sim.invalid) {
      showCannotTestError();
      return;
    }
    doEval();
  };

  const chipButtons = (
    <fieldset role="group">
      <button
        onClick={evalIfCan}
        onKeyDown={evalIfCan}
        disabled={!state.sim.pending || !inputValid}
      >
        <Trans>Eval</Trans>
      </button>
      <button
        onClick={() => {
          if (state.sim.invalid) {
            showCannotTestError();
            return;
          }
          clockActions.reset();
        }}
        style={{ maxWidth: "initial" }}
        disabled={!state.sim.clocked}
      >
        <Trans>Reset</Trans>
      </button>
      <button
        onClick={() => {
          if (state.sim.invalid) {
            showCannotTestError();
            return;
          }
          clockActions.toggle();
        }}
        style={{ minWidth: "7em", textAlign: "start" }}
        disabled={!state.sim.clocked}
      >
        <Trans>Clock</Trans>:{"\u00a0"}
        <Clockface />
      </button>
    </fieldset>
  );

  const visualizations: [string, ReactNode][] = makeVisualizationsWithId(
    {
      parts: state.sim.chip,
    },
    () => {
      dispatch.current({ action: "updateChip" });
    },
    state.controls.visualizationParameters,
  );

  const pinResetDispatcher = new PinResetDispatcher();

  const pinsPanel = (
    <Panel
      className="_parts_panel"
      header={
        <>
          <div>
            <Trans>Chip</Trans> {state.controls.chipName}
          </div>
          {chipButtons}
        </>
      }
    >
      {state.sim.invalid ? (
        <Trans>Syntax errors in the HDL code or test</Trans>
      ) : (
        state.controls.chipName != "" && (
          <>
            <PinContext.Provider value={pinResetDispatcher}>
              <FullPinout
                sim={state.sim}
                toggle={actions.toggle}
                setInputValid={setInputValid}
                hideInternal={state.controls.usingBuiltin}
              />
            </PinContext.Provider>
            {visualizations.length > 0 && (
              <Accordian summary={<Trans>Visualization</Trans>} open={true}>
                <main>{visualizations.map(([_, v]) => v)}</main>
              </Accordian>
            )}
          </>
        )
      )}
    </Panel>
  );

  const testPanel = (
    <TestPanel
      runner={runner}
      disabled={state.sim.invalid}
      prefix={
        state.controls.tests.length > 1 ? (
          <select
            value={state.controls.testName}
            onChange={({ target: { value } }) => {
              actions.loadTest(value);
            }}
            data-testid="test-picker"
          >
            {state.controls.tests.map((test) => (
              <option key={test} value={test}>
                {test}
              </option>
            ))}
          </select>
        ) : (
          <></>
        )
      }
      tst={[tst, setTst, state.controls.span]}
      cmp={[cmp, setCmp]}
      out={[out, setOut]}
      setPath={setTstPath}
      speed={state.config.speed}
      onSpeedChange={(speed) => {
        dispatch.current({ action: "updateConfig", payload: { speed } });
      }}
    />
  );

  return (
    <>
      <div className="Page ChipPage grid">
        {hdlPanel}
        {pinsPanel}
        {testPanel}
      </div>
    </>
  );
};

export default Chip;
