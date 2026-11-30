"use client";

import { use, useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import {
  type GodotEngine,
  ReadingsContext,
  toSimulationValues,
} from "../_lib/simulation";

// The Godot Web export in `/public`, without the file extension.
const EXECUTABLE = "/irriguide-sims";

export default function Simulation() {
  const readings = use(ReadingsContext);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Set when the effect is cleaned up, e.g. right after the first run in Strict Mode.
    // Godot engines share one loader, so an engine must never start for a run that was already cleaned up.
    let cancelled = false;
    let engine: GodotEngine | null = null;

    // With `canvasResizePolicy: 0`, Godot renders at the canvas' own pixel size, so keep it matched to the panel.
    const resizeObserver = new ResizeObserver(() => {
      canvas.width = Math.round(canvas.clientWidth * window.devicePixelRatio);
      canvas.height = Math.round(canvas.clientHeight * window.devicePixelRatio);
    });
    resizeObserver.observe(canvas);

    // Sent by the simulation once `window.irriguide` is ready to take values.
    function handleReady() {
      setReady(true);
    }
    window.addEventListener("irriguide:ready", handleReady);

    function startGame() {
      if (cancelled || !canvas || !window.Engine) return;

      const current = new window.Engine({
        canvas,
        executable: EXECUTABLE,
        args: [],
      });
      engine = current;

      current
        .startGame({ canvasResizePolicy: 0, focusCanvas: false })
        .then(() => {
          // Left the page while the engine was still loading, when it could not be asked to quit yet.
          if (cancelled) current.requestQuit();
        })
        .catch((error) => {
          console.error("Unable to start the simulation", error);
          setFailed(true);
        });
    }

    // The script defines `window.Engine` once per page, so coming back to this page reuses it.
    // Start on the next task either way, so a run that is cleaned up right away never starts an engine.
    let script: HTMLScriptElement | null = null;
    let timeout: number | undefined;
    if (window.Engine) {
      timeout = window.setTimeout(startGame);
    } else {
      script = document.createElement("script");
      script.src = `${EXECUTABLE}.js`;
      script.onload = startGame;
      script.onerror = () => setFailed(true);
      document.body.appendChild(script);
    }

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      engine?.requestQuit();
      resizeObserver.disconnect();
      window.removeEventListener("irriguide:ready", handleReady);
      script?.remove();
    };
  }, []);

  useEffect(() => {
    if (!ready || !readings) return;
    window.irriguide?.set(toSimulationValues(readings));
  }, [ready, readings]);

  return (
    <Card className="relative min-h-96 py-0">
      {/* Godot finds its canvas by id when it creates the WebGL context. */}
      <canvas
        id="irriguide-simulation"
        ref={canvasRef}
        className="absolute inset-0 size-full"
      />
      {!ready && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-card text-xs">
          {failed ? (
            <p className="text-destructive">Unable to load the simulation.</p>
          ) : (
            <>
              <Spinner className="size-5" />
              <p>Loading simulation</p>
            </>
          )}
        </div>
      )}
    </Card>
  );
}
