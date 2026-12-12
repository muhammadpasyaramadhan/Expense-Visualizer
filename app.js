"use strict";

(function () {
  var STORAGE_KEY = "ebv.transactions.v1";
  var BUDGET_KEY = "ebv.budget.v1";
  var CATEGORY_COLORS = {
    Food: "#f59e0b",
    Transport: "#3b82f6",
    Fun: "#8b5cf6"
  };

  var form = document.getElementById("transactionForm");
  var nameInput = document.getElementById("itemName");
  var amountInput = document.getElementById("itemAmount");
  var categoryInput = document.getElementById("itemCategory");
  var formError = document.getElementById("formError");
  var listEl = document.getElementById("transactionList");
  var emptyState = document.getElementById("emptyState");
  var balanceValueEl = document.getElementById("balanceValue");
  var balanceSpentEl = document.getElementById("balanceSpent");
  var budgetInput = document.getElementById("budgetInput");
  var canvas = document.getElementById("pieChart");
  var legendEl = document.getElementById("chartLegend");

  var transactions = loadTransactions();
  var budget = loadBudget();

  function loadTransactions() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      var data = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(data)) return [];
      return data.filter(function (t) {
        return (
          t &&
          typeof t.id === "string" &&
          typeof t.name === "string" &&
          typeof t.amount === "number" &&
          isFinite(t.amount) &&
          CATEGORY_COLORS.hasOwnProperty(t.category)
        );
      });
    } catch (err) {
      return [];
    }
  }

  function saveTransactions() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
    } catch (err) {
      /* storage unavailable (private mode); app keeps working in-memory */
    }
  }

  function loadBudget() {
    var raw = null;
    try {
      raw = window.localStorage.getItem(BUDGET_KEY);
    } catch (err) {
      return 0;
    }
    var value = raw === null ? 0 : Number(raw);
    return isFinite(value) && value >= 0 ? value : 0;
  }

  function saveBudget(value) {
    try {
      window.localStorage.setItem(BUDGET_KEY, String(value));
    } catch (err) {
      /* ignore */
    }
  }

  function formatRp(value) {
    return "Rp" + Math.round(value).toLocaleString("id-ID");
  }

  function escapeHtml(text) {
    var div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  /* ---------- Validation + add ---------- */

  form.addEventListener("submit", function (event) {
    event.preventDefault();

    var name = nameInput.value.trim();
    var amount = Number(amountInput.value);
    var category = categoryInput.value;
    var errors = [];

    if (!name) errors.push("Nama item wajib diisi.");
    if (!amountInput.value.trim() || !isFinite(amount) || amount <= 0) {
      errors.push("Jumlah harus berupa angka lebih dari 0.");
    }
    if (!category) errors.push("Kategori wajib dipilih.");

    if (errors.length) {
      formError.textContent = errors.join(" ");
      formError.hidden = false;
      return;
    }

    formError.hidden = true;
    transactions.unshift({
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      name: name,
      amount: Math.round(amount),
      category: category
    });
    saveTransactions();

    form.reset();
    nameInput.focus();
    render();
  });

  /* ---------- Delete ---------- */

  listEl.addEventListener("click", function (event) {
    var button = event.target.closest(".btn-delete");
    if (!button) return;
    var id = button.getAttribute("data-id");
    transactions = transactions.filter(function (t) {
      return t.id !== id;
    });
    saveTransactions();
    render();
  });

  /* ---------- Budget ---------- */

  budgetInput.value = budget > 0 ? budget : "";
  budgetInput.addEventListener("input", function () {
    var value = Number(budgetInput.value);
    budget = isFinite(value) && value >= 0 ? value : 0;
    saveBudget(budget);
    render();
  });

  /* ---------- Rendering ---------- */

  function categoryTotals() {
    var totals = { Food: 0, Transport: 0, Fun: 0 };
    transactions.forEach(function (t) {
      totals[t.category] += t.amount;
    });
    return totals;
  }

  function renderBalance(totals) {
    var spent = totals.Food + totals.Transport + totals.Fun;
    var balance = budget - spent;
    balanceValueEl.textContent = formatRp(balance);
    balanceValueEl.classList.toggle("over-budget", balance < 0);
    balanceSpentEl.textContent =
      "Terpakai " + formatRp(spent) + " dari " + formatRp(budget);
  }

  function renderList() {
    listEl.innerHTML = "";
    emptyState.hidden = transactions.length > 0;

    transactions.forEach(function (t) {
      var li = document.createElement("li");
      li.className = "transaction-item";
      li.innerHTML =
        '<span class="swatch" style="background:' + CATEGORY_COLORS[t.category] + '"></span>' +
        '<span class="transaction-info">' +
        '<span class="transaction-name">' + escapeHtml(t.name) + "</span>" +
        '<span class="transaction-meta">' + escapeHtml(t.category) + "</span>" +
        "</span>" +
        '<span class="transaction-amount">-' + formatRp(t.amount) + "</span>" +
        '<button type="button" class="btn-delete" data-id="' + t.id + '" aria-label="Hapus ' +
        escapeHtml(t.name) + '">&#10005;</button>';
      listEl.appendChild(li);
    });
  }

  function renderChart(totals) {
    var ctx = canvas.getContext("2d");
    var size = canvas.width;
    var cx = size / 2;
    var cy = size / 2;
    var radius = size * 0.42;
    var categories = Object.keys(CATEGORY_COLORS);
    var spent = categories.reduce(function (sum, key) {
      return sum + totals[key];
    }, 0);

    ctx.clearRect(0, 0, size, size);

    if (spent <= 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(128,128,128,0.2)";
      ctx.fill();
    } else {
      var start = -Math.PI / 2;
      categories.forEach(function (key) {
        if (totals[key] <= 0) return;
        var angle = (totals[key] / spent) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, radius, start, start + angle);
        ctx.closePath();
        ctx.fillStyle = CATEGORY_COLORS[key];
        ctx.fill();
        start += angle;
      });
    }

    legendEl.innerHTML = categories
      .map(function (key) {
        var pct = spent > 0 ? Math.round((totals[key] / spent) * 100) : 0;
        return (
          '<li><span class="swatch" style="background:' + CATEGORY_COLORS[key] +
          '"></span>' + key + " &middot; " + formatRp(totals[key]) + " (" + pct + "%)</li>"
        );
      })
      .join("");
  }

  function render() {
    var totals = categoryTotals();
    renderBalance(totals);
    renderList();
    renderChart(totals);
  }

  render();
})();
