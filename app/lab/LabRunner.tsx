"use client";

import { useState, useTransition } from "react";
import {
  EXPERIMENTS,
  SCENARIOS,
  type ExperimentResult,
  type Outcome,
  type Scenario,
} from "@/lib/lab-types";
import { runExperimentAction } from "./actions";

const OUTCOME_LABEL: Record<Outcome, string> = {
  granted: "purchase granted",
  rejected: "rejected: not enough coins",
  ignored: "ignored: duplicate request",
  error: "error",
};

function Result({ result }: { result: ExperimentResult }) {
  return (
    <div className={result.correct ? "result result-ok" : "result result-bad"} role="status">
      <p className="result-verdict">{result.correct ? "Correct" : "Bug"}</p>
      <ul className="plain">
        {result.outcomes.map((outcome, index) => (
          <li key={index}>
            Request {index + 1}: {OUTCOME_LABEL[outcome]}
          </li>
        ))}
      </ul>
      <p>
        Purchases granted: <strong>{result.granted}</strong> (worth{" "}
        {result.granted * result.price} coins)
        <br />
        Coins charged: <strong>{result.charged}</strong>
        <br />
        Final balance: <strong>{result.finalBalance}</strong> (started at {result.startBalance})
      </p>
    </div>
  );
}

export function LabRunner() {
  const [results, setResults] = useState<Record<string, ExperimentResult>>({});
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function run(scenario: Scenario, strategy: ExperimentResult["strategy"]) {
    const id = `${scenario}/${strategy}`;
    setError(null);
    setRunning(id);
    startTransition(async () => {
      const response = await runExperimentAction(scenario, strategy);
      if (response.ok) setResults((previous) => ({ ...previous, [id]: response.result }));
      else setError(response.message);
      setRunning(null);
    });
  }

  return (
    <>
      {error && (
        <p className="note note-error" role="alert">
          {error}
        </p>
      )}
      {(Object.keys(SCENARIOS) as Scenario[]).map((scenario) => (
        <section key={scenario}>
          <h2>{SCENARIOS[scenario].title}</h2>
          <p className="lede">{SCENARIOS[scenario].description}</p>
          <ul className="cards">
            {EXPERIMENTS.filter((e) => e.scenario === scenario).map((experiment) => {
              const id = `${experiment.scenario}/${experiment.strategy}`;
              const result = results[id];
              return (
                <li key={id} className="card card-stack">
                  <div>
                    <h3>{experiment.title}</h3>
                    <p>{experiment.description}</p>
                  </div>
                  <div className="action">
                    <button type="button" onClick={() => run(scenario, experiment.strategy)} disabled={isPending}>
                      {running === id ? "Running…" : "Run it"}
                    </button>
                  </div>
                  {result && <Result result={result} />}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}
