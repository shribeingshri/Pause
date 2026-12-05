"use strict";

document.addEventListener("DOMContentLoaded", async () => {
  const container = document.getElementById("eval-content");
  try {
    const resp = await fetch("/api/eval");
    if (!resp.ok) throw new Error("Evaluation report unavailable.");
    const data = await resp.json();
    container.textContent = "";

    if (data.evaluation) {
      renderEvalTable(container, "Handwritten Cases (42 curated scam & legit examples)", data.evaluation.handwritten);
      renderEvalTable(container, "Held-Out Test Split (deduplicated, leak-free)", data.evaluation.heldout);
    }

    if (data.model_metadata && data.model_metadata.models) {
      renderModelMetadata(container, data.model_metadata);
    }
  } catch (err) {
    container.textContent = err.message || "Could not load evaluation metrics.";
  }
});

function renderEvalTable(parent, title, section) {
  if (!section) return;
  const h3 = document.createElement("h3");
  h3.textContent = title;
  h3.style.color = "#0f1d3a";
  parent.appendChild(h3);

  const wrap = document.createElement("div");
  wrap.className = "table-wrap";
  const table = document.createElement("table");

  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");
  ["Engine", "Decided / Total", "Not Sure", "Precision", "Scam Recall", "F1", "Legit FPR", "TN / FP / FN / TP"].forEach((col) => {
    const th = document.createElement("th");
    th.textContent = col;
    headRow.appendChild(th);
  });
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  ["rules_only", "ml_only", "hybrid"].forEach((eng) => {
    const m = section[eng];
    if (!m) return;
    const tr = document.createElement("tr");
    const cm = m.confusion_matrix;
    const cells = [
      eng,
      `${m.decided_cases} / ${m.total_cases}`,
      String(m.not_sure_count),
      m.precision.toFixed(4),
      m.scam_recall_on_decided.toFixed(4),
      m.f1_on_decided.toFixed(4),
      m.legit_fpr_on_decided.toFixed(4),
      `${cm.tn} / ${cm.fp} / ${cm.fn} / ${cm.tp}`,
    ];
    cells.forEach((val) => {
      const td = document.createElement("td");
      td.textContent = val;
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  wrap.appendChild(table);
  parent.appendChild(wrap);
}

function renderModelMetadata(parent, meta) {
  const h3 = document.createElement("h3");
  h3.textContent = "Trained Scikit-Learn Models";
  h3.style.color = "#0f1d3a";
  h3.style.marginTop = "24px";
  parent.appendChild(h3);

  const p = document.createElement("p");
  p.textContent = `Algorithm: ${meta.algorithm} | Trained UTC: ${meta.trained_at_utc}`;
  p.style.color = "#52607a";
  parent.appendChild(p);

  const wrap = document.createElement("div");
  wrap.className = "table-wrap";
  const table = document.createElement("table");
  const thead = document.createElement("thead");
  const hr = document.createElement("tr");
  ["Model", "Train / Val / Eval Rows", "Best C", "Eval F1 / Macro F1", "Artifact Size"].forEach((c) => {
    const th = document.createElement("th");
    th.textContent = c;
    hr.appendChild(th);
  });
  thead.appendChild(hr);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  Object.values(meta.models).forEach((m) => {
    const tr = document.createElement("tr");
    const f1Val = m.eval_metrics ? m.eval_metrics.f1.toFixed(4) : (m.eval_macro_f1 ? m.eval_macro_f1.toFixed(4) : "-");
    [
      m.model_name,
      `${m.train_rows} / ${m.val_rows} / ${m.eval_rows}`,
      String(m.best_C),
      f1Val,
      `${m.artifact_size_mb} MB`,
    ].forEach((val) => {
      const td = document.createElement("td");
      td.textContent = val;
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  wrap.appendChild(table);
  parent.appendChild(wrap);
}
