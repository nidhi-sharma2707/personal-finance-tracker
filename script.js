(function () {
  "use strict";

  var STORAGE_KEY = "personal-finance-transactions";
  var BUDGET_KEY = "personal-finance-monthly-budget";
  var THEME_KEY = "personal-finance-theme";

  var CATEGORIES = {
    expenditure: ["Food", "Rent", "Travel", "Bills", "Shopping", "Other"],
    income: ["Salary", "Freelance", "Gift", "Other"]
  };

  var state = [];
  var monthlyBudget = null;
  var currentTheme = "light";

  var form = document.getElementById("transaction-form");
  var amountInput = document.getElementById("amount");
  var categorySelect = document.getElementById("category");
  var dateInput = document.getElementById("date");
  var commentInput = document.getElementById("comment");
  var errorsBox = document.getElementById("form-errors");
  var statusBox = document.getElementById("form-status");
  var monthSelect = document.getElementById("month-filter");
  var budgetInput = document.getElementById("monthly-budget");
  var budgetStatus = document.getElementById("budget-status");
  var budgetError = document.getElementById("budget-error");
  var budgetMeter = document.getElementById("budget-meter");
  var budgetFill = document.getElementById("budget-fill");
  var budgetPercent = document.getElementById("budget-percent");
  var budgetUsed = document.getElementById("budget-used");
  var periodEl = document.getElementById("overview-period");
  var incomeCount = document.getElementById("income-count");
  var expenseCount = document.getElementById("expense-count");
  var transactionCount = document.getElementById("transaction-count");
  var themeToggle = document.getElementById("theme-toggle");
  var exportButton = document.getElementById("export-button");
  var importButton = document.getElementById("import-button");
  var importFile = document.getElementById("import-file");
  var dataStatus = document.getElementById("data-status");
  var incomeEl = document.getElementById("total-income");
  var expenditureEl = document.getElementById("total-expenditure");
  var balanceEl = document.getElementById("net-balance");
  var balanceCard = document.getElementById("balance-card");
  var barsEl = document.getElementById("category-bars");
  var listEl = document.getElementById("transaction-list");

  function todayISO() {
    var now = new Date();
    var month = String(now.getMonth() + 1).padStart(2, "0");
    var day = String(now.getDate()).padStart(2, "0");
    return now.getFullYear() + "-" + month + "-" + day;
  }

  function newId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      try {
        return window.crypto.randomUUID();
      } catch (err) {
        /* file:// pages may block randomUUID */
      }
    }
    return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  }

  function toPaise(rupees) {
    return Math.round(Number(rupees) * 100);
  }

  function formatINR(rupees) {
    var paise = toPaise(rupees);
    var negative = paise < 0;
    var abs = Math.abs(paise);
    var hasPaise = abs % 100 !== 0;
    var formatted = new Intl.NumberFormat("en-IN", {
      minimumFractionDigits: hasPaise ? 2 : 0,
      maximumFractionDigits: 2
    }).format(abs / 100);
    return (negative ? "-" : "") + "₹" + formatted;
  }

  function formatDate(iso) {
    var parts = iso.split("-");
    var date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return date.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric"
    });
  }

  function formatMonth(key) {
    var parts = key.split("-");
    var date = new Date(Number(parts[0]), Number(parts[1]) - 1, 1);
    return date.toLocaleDateString("en-IN", {
      month: "long",
      year: "numeric"
    });
  }

  function isIsoDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return false;
    }
    var parts = value.split("-");
    var year = Number(parts[0]);
    var month = Number(parts[1]);
    var day = Number(parts[2]);
    var date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  }

  function load() {
    var raw = null;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
    } catch (err) {
      state = [];
      return;
    }
    if (!raw) {
      state = [];
      return;
    }
    try {
      var parsed = JSON.parse(raw);
      state = Array.isArray(parsed) ? parsed.filter(isValidRecord) : [];
    } catch (err) {
      state = [];
    }
  }

  function isValidRecord(item) {
    if (!item || typeof item !== "object") {
      return false;
    }
    if (item.type !== "income" && item.type !== "expenditure") {
      return false;
    }
    if (typeof item.amount !== "number" || !(item.amount > 0) || !isFinite(item.amount)) {
      return false;
    }
    if (typeof item.category !== "string" || CATEGORIES[item.type].indexOf(item.category) === -1) {
      return false;
    }
    if (typeof item.date !== "string" || !isIsoDate(item.date)) {
      return false;
    }
    if (typeof item.comment !== "string") {
      return false;
    }
    if (typeof item.id !== "string" || item.id === "") {
      return false;
    }
    return typeof item.createdAt === "number";
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (err) {
      setStatus("Could not store this on the device. Your changes may disappear after you close the browser.", true);
      return false;
    }
  }

  function setStatus(message, isError) {
    statusBox.textContent = message;
    statusBox.hidden = message === "";
    statusBox.classList.toggle("is-error", Boolean(isError));
  }

  function selectedType() {
    var checked = form.querySelector('input[name="type"]:checked');
    return checked ? checked.value : "expenditure";
  }

  function setCategories(type, preserve) {
    var list = CATEGORIES[type] || CATEGORIES.expenditure;
    var previous = preserve ? categorySelect.value : "";
    categorySelect.replaceChildren();
    list.forEach(function (name) {
      var option = document.createElement("option");
      option.value = name;
      option.textContent = name;
      categorySelect.appendChild(option);
    });
    if (list.indexOf(previous) !== -1) {
      categorySelect.value = previous;
    }
  }

  function clearFieldErrors() {
    ["field-amount", "field-category", "field-date"].forEach(function (id) {
      var field = document.getElementById(id);
      field.classList.remove("invalid");
      var control = field.querySelector("input, select, textarea");
      if (control) {
        control.removeAttribute("aria-invalid");
      }
    });
  }

  function showErrors(problems) {
    clearFieldErrors();
    errorsBox.replaceChildren();
    if (problems.length === 0) {
      errorsBox.hidden = true;
      return;
    }
    errorsBox.hidden = false;
    var title = document.createElement("p");
    title.textContent = problems.length === 1
      ? "Please correct the following item:"
      : "Please correct the following items:";
    var list = document.createElement("ul");
    problems.forEach(function (problem) {
      var li = document.createElement("li");
      li.textContent = problem.message;
      list.appendChild(li);
      var field = document.getElementById(problem.fieldId);
      if (field) {
        field.classList.add("invalid");
        var control = field.querySelector("input, select, textarea");
        if (control) {
          control.setAttribute("aria-invalid", "true");
        }
      }
    });
    errorsBox.append(title, list);
  }

  function parseAmount(raw) {
    var trimmed = raw.trim();
    if (trimmed === "") {
      return { kind: "blank" };
    }
    var cleaned = trimmed.replace(/₹/g, "").replace(/,/g, "").replace(/\s/g, "");
    if (cleaned === "" || cleaned === "+" || cleaned === "-") {
      return { kind: "blank" };
    }
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(cleaned)) {
      return { kind: "invalid" };
    }
    var value = Number(cleaned);
    if (!isFinite(value) || !Number.isSafeInteger(toPaise(value))) {
      return { kind: "invalid" };
    }
    if (value < 0) {
      return { kind: "negative" };
    }
    if (Math.round(value * 100) === 0) {
      return { kind: "zero" };
    }
    return { kind: "ok", amount: Math.round(value * 100) / 100 };
  }

  function validate() {
    var problems = [];
    var amount = parseAmount(amountInput.value);
    if (amount.kind === "blank") {
      problems.push({
        fieldId: "field-amount",
        message: "Amount is blank. Enter a number of rupees greater than zero."
      });
    } else if (amount.kind === "zero") {
      problems.push({
        fieldId: "field-amount",
        message: "Amount is zero. Enter a number of rupees greater than zero."
      });
    } else if (amount.kind === "negative") {
      problems.push({
        fieldId: "field-amount",
        message: "Amount is negative. Enter a number of rupees greater than zero."
      });
    } else if (amount.kind !== "ok") {
      problems.push({
        fieldId: "field-amount",
        message: "Amount must be a number of rupees greater than zero."
      });
    }

    var type = selectedType();
    var category = categorySelect.value;
    if (!CATEGORIES[type] || CATEGORIES[type].indexOf(category) === -1) {
      problems.push({
        fieldId: "field-category",
        message: "Category does not match the selected type. Choose a category from the list."
      });
    }

    if (dateInput.value.trim() === "") {
      problems.push({
        fieldId: "field-date",
        message: "Date is missing. Choose a date."
      });
    } else if (!isIsoDate(dateInput.value)) {
      problems.push({
        fieldId: "field-date",
        message: "Date is not valid. Choose a real date."
      });
    }

    return { problems: problems, amount: amount, type: type, category: category };
  }

  function filteredTransactions() {
    var month = monthSelect.value || "all";
    if (month === "all") {
      return state.slice();
    }
    return state.filter(function (item) {
      return item.date.slice(0, 7) === month;
    });
  }

  function renderMonthOptions() {
    var current = monthSelect.value || "all";
    var seen = {};
    state.forEach(function (item) {
      seen[item.date.slice(0, 7)] = true;
    });
    var months = Object.keys(seen).sort().reverse();
    monthSelect.replaceChildren();
    var all = document.createElement("option");
    all.value = "all";
    all.textContent = "All months";
    monthSelect.appendChild(all);
    months.forEach(function (key) {
      var option = document.createElement("option");
      option.value = key;
      option.textContent = formatMonth(key);
      monthSelect.appendChild(option);
    });
    var stillThere = Array.prototype.some.call(monthSelect.options, function (option) {
      return option.value === current;
    });
    monthSelect.value = stillThere ? current : "all";
  }

  function validMoney(value) {
    return typeof value === "number" && isFinite(value) &&
      Number.isSafeInteger(toPaise(value)) && toPaise(value) > 0 &&
      value === toPaise(value) / 100;
  }

  function loadBudget() {
    try {
      var stored = JSON.parse(localStorage.getItem(BUDGET_KEY));
      if (validMoney(stored)) {
        monthlyBudget = stored;
        budgetInput.value = String(stored);
      }
    } catch (err) {
      budgetError.textContent = "Could not load the saved budget.";
      budgetError.hidden = false;
    }
  }

  function renderBudget(expensePaise) {
    budgetStatus.classList.remove("is-error");
    budgetMeter.hidden = true;
    budgetUsed.hidden = true;
    if (monthSelect.value === "all") {
      budgetStatus.textContent = "Choose a month to view your budget.";
    } else if (monthlyBudget === null) {
      budgetStatus.textContent = "Enter a monthly budget to see how much is left.";
    } else {
      var remainingPaise = toPaise(monthlyBudget) - expensePaise;
      budgetStatus.textContent = remainingPaise < 0
        ? formatINR(-remainingPaise / 100) + " over budget."
        : formatINR(remainingPaise / 100) + " left this month.";
      budgetStatus.classList.toggle("is-error", remainingPaise < 0);
      var percent = expensePaise / toPaise(monthlyBudget) * 100;
      budgetMeter.hidden = false;
      budgetUsed.hidden = false;
      budgetUsed.textContent = formatINR(expensePaise / 100) + " spent of " +
        formatINR(monthlyBudget);
      budgetPercent.textContent = new Intl.NumberFormat("en-IN", {
        maximumFractionDigits: 1
      }).format(percent) + "% used";
      budgetFill.style.width = Math.min(100, percent) + "%";
      budgetFill.classList.toggle("is-over", remainingPaise < 0);
    }
  }

  function applyTheme(theme) {
    currentTheme = theme;
    document.documentElement.dataset.theme = theme;
    themeToggle.textContent = theme === "dark" ? "Light mode" : "Dark mode";
  }

  function loadTheme() {
    try {
      applyTheme(localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light");
    } catch (err) {
      applyTheme("light");
    }
  }

  function setDataStatus(message, isError) {
    dataStatus.textContent = message;
    dataStatus.hidden = message === "";
    dataStatus.classList.toggle("is-error", Boolean(isError));
  }

  function exportData() {
    var backup = {
      version: 1,
      transactions: state,
      monthlyBudget: monthlyBudget,
      theme: currentTheme
    };
    var blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = "transactions.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    setDataStatus("Export prepared.", false);
  }

  function validateBackup(backup) {
    // Also accept a plain transaction array from an older version.
    if (Array.isArray(backup)) {
      backup = {
        version: 1,
        transactions: backup,
        monthlyBudget: monthlyBudget,
        theme: currentTheme
      };
    }
    if (!backup || backup.version !== 1 || !Array.isArray(backup.transactions) ||
        (backup.monthlyBudget !== null && !validMoney(backup.monthlyBudget)) ||
        (backup.theme !== "light" && backup.theme !== "dark")) {
      return null;
    }
    var ids = new Set();
    var valid = backup.transactions.every(function (item) {
      if (!isValidRecord(item) || !validMoney(item.amount) ||
          !isFinite(item.createdAt) || ids.has(item.id)) {
        return false;
      }
      ids.add(item.id);
      return true;
    });
    return valid ? backup : null;
  }

  function storeBackup(backup) {
    // Save all values before replacing the current in-memory data.
    var entries = [
      [STORAGE_KEY, JSON.stringify(backup.transactions)],
      [BUDGET_KEY, backup.monthlyBudget === null ? null : JSON.stringify(backup.monthlyBudget)],
      [THEME_KEY, backup.theme]
    ];
    var previous = [];
    var written = 0;
    function writeEntry(key, value) {
      if (value === null) {
        localStorage.removeItem(key);
      } else {
        localStorage.setItem(key, value);
      }
    }
    try {
      previous = entries.map(function (entry) {
        return [entry[0], localStorage.getItem(entry[0])];
      });
      entries.forEach(function (entry) {
        writeEntry(entry[0], entry[1]);
        written += 1;
      });
      return true;
    } catch (err) {
      // Restore any values already changed if storage rejects the import.
      var restored = true;
      while (written > 0) {
        written -= 1;
        try {
          writeEntry(previous[written][0], previous[written][1]);
        } catch (rollbackError) {
          restored = false;
        }
      }
      setDataStatus(restored
        ? "Could not save the imported data. Your current data is unchanged."
        : "Could not save the import or fully restore stored values. Your open tracker is unchanged.", true);
      return false;
    }
  }

  async function importData(file) {
    var backup;
    try {
      backup = validateBackup(JSON.parse(await file.text()));
    } catch (err) {
      backup = null;
    }
    if (!backup) {
      setDataStatus("Invalid backup file. Your current data has not been changed.", true);
      return;
    }
    if (!window.confirm("Import " + backup.transactions.length +
        " transaction(s)? This replaces your current data and saved settings.")) {
      setDataStatus("Import cancelled. Your current data is unchanged.", false);
      return;
    }
    if (!storeBackup(backup)) {
      return;
    }
    state = backup.transactions;
    monthlyBudget = backup.monthlyBudget;
    budgetInput.value = monthlyBudget === null ? "" : String(monthlyBudget);
    budgetInput.removeAttribute("aria-invalid");
    budgetError.hidden = true;
    applyTheme(backup.theme);
    render();
    setDataStatus("Import successful. Your data has been restored.", false);
  }

  function renderSummary(items) {
    var incomePaise = 0;
    var expensePaise = 0;
    items.forEach(function (item) {
      var paise = toPaise(item.amount);
      if (item.type === "income") {
        incomePaise += paise;
      } else {
        expensePaise += paise;
      }
    });
    var netPaise = incomePaise - expensePaise;
    var incomes = items.filter(function (item) { return item.type === "income"; }).length;
    var expenses = items.length - incomes;
    incomeCount.textContent = incomes + (incomes === 1 ? " income transaction" : " income transactions");
    expenseCount.textContent = expenses + (expenses === 1 ? " expense transaction" : " expense transactions");
    transactionCount.textContent = items.length + (items.length === 1 ? " transaction" : " transactions");
    periodEl.textContent = monthSelect.value === "all"
      ? "All transactions"
      : formatMonth(monthSelect.value);
    incomeEl.textContent = formatINR(incomePaise / 100);
    expenditureEl.textContent = formatINR(expensePaise / 100);
    balanceEl.textContent = formatINR(netPaise / 100);
    balanceCard.classList.toggle("negative", netPaise < 0);
    renderBudget(expensePaise);
  }

  function renderBars(items) {
    var totals = CATEGORIES.expenditure.map(function (name, index) {
      return { name: name, paise: 0, order: index };
    });
    items.forEach(function (item) {
      if (item.type !== "expenditure") {
        return;
      }
      var row = totals.filter(function (entry) {
        return entry.name === item.category;
      })[0];
      if (row) {
        row.paise += toPaise(item.amount);
      }
    });
    totals.sort(function (a, b) {
      if (b.paise !== a.paise) {
        return b.paise - a.paise;
      }
      return a.order - b.order;
    });
    var max = totals.reduce(function (highest, entry) {
      return entry.paise > highest ? entry.paise : highest;
    }, 0);

    barsEl.replaceChildren();
    totals.forEach(function (entry) {
      var row = document.createElement("div");
      row.className = "bar-row";

      var labels = document.createElement("div");
      labels.className = "bar-label-row";
      var name = document.createElement("span");
      name.className = "bar-name";
      name.textContent = entry.name;
      var amount = document.createElement("span");
      amount.className = "bar-amount";
      amount.textContent = formatINR(entry.paise / 100);
      labels.append(name, amount);

      var track = document.createElement("div");
      track.className = "bar-track";
      track.setAttribute("aria-hidden", "true");
      var fill = document.createElement("div");
      fill.className = "bar-fill" + (entry.paise > 0 ? " has-value" : "");
      var width = max === 0 ? 0 : (entry.paise / max) * 100;
      fill.style.width = width + "%";
      track.appendChild(fill);

      row.append(labels, track);
      barsEl.appendChild(row);
    });
  }

  function renderList(items) {
    var sorted = items.slice().sort(function (a, b) {
      if (a.date !== b.date) {
        return a.date < b.date ? 1 : -1;
      }
      if (a.createdAt !== b.createdAt) {
        return b.createdAt - a.createdAt;
      }
      return a.id < b.id ? 1 : -1;
    });

    listEl.replaceChildren();
    if (sorted.length === 0) {
      var empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = state.length === 0
        ? "No transactions yet."
        : "No transactions in this month.";
      listEl.appendChild(empty);
      return;
    }

    sorted.forEach(function (item) {
      var article = document.createElement("article");
      article.className = "tx " + item.type;

      var title = document.createElement("div");
      title.className = "tx-title";
      var marker = document.createElement("span");
      marker.className = "tx-icon";
      marker.setAttribute("aria-hidden", "true");
      marker.textContent = item.type === "income" ? "↙" : "↗";

      var detail = document.createElement("div");
      var category = document.createElement("p");
      category.className = "tx-category";
      category.textContent = item.category;
      detail.appendChild(category);
      if (item.comment !== "") {
        var comment = document.createElement("p");
        comment.className = "tx-comment";
        comment.textContent = item.comment;
        detail.appendChild(comment);
      }
      title.append(marker, detail);

      var kind = document.createElement("p");
      kind.className = "tx-kind";
      kind.textContent = item.type === "income" ? "Income" : "Expenditure";
      var date = document.createElement("p");
      date.className = "tx-date";
      date.textContent = formatDate(item.date);
      var amount = document.createElement("p");
      amount.className = "tx-amount";
      amount.textContent = (item.type === "income" ? "+" : "−") + formatINR(item.amount);
      article.append(title, kind, date, amount);

      var button = document.createElement("button");
      button.type = "button";
      button.className = "delete-btn";
      button.dataset.id = item.id;
      button.textContent = "Delete";
      var label = (item.type === "income" ? "Income" : "Expenditure") +
        ", " + formatINR(item.amount) + ", " + item.category + ", " + formatDate(item.date);
      button.setAttribute("aria-label", "Delete " + label);
      article.appendChild(button);
      listEl.appendChild(article);
    });
  }

  function render() {
    renderMonthOptions();
    var items = filteredTransactions();
    renderSummary(items);
    renderBars(items);
    renderList(items);
  }

  function resetEntryFields() {
    amountInput.value = "";
    commentInput.value = "";
    dateInput.value = todayISO();
    clearFieldErrors();
    showErrors([]);
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    statusBox.hidden = true;
    statusBox.textContent = "";
    var result = validate();
    showErrors(result.problems);
    if (result.problems.length > 0) {
      var first = document.getElementById(result.problems[0].fieldId);
      var control = first && first.querySelector("input, select, textarea");
      if (control) {
        control.focus();
      }
      return;
    }

    state.push({
      id: newId(),
      type: result.type,
      amount: result.amount.amount,
      category: result.category,
      date: dateInput.value,
      comment: commentInput.value.replace(/\r\n/g, "\n").trim(),
      createdAt: Date.now()
    });
    var stored = save();
    resetEntryFields();
    render();
    if (stored) {
      setStatus("Transaction added.", false);
    }
    amountInput.focus();
  });

  form.addEventListener("change", function (event) {
    if (event.target.name === "type") {
      setCategories(event.target.value, true);
    }
  });

  form.addEventListener("input", function () {
    if (!statusBox.hidden && !statusBox.classList.contains("is-error")) {
      setStatus("", false);
    }
  });

  themeToggle.addEventListener("click", function () {
    applyTheme(currentTheme === "dark" ? "light" : "dark");
    try {
      localStorage.setItem(THEME_KEY, currentTheme);
    } catch (err) {
      setDataStatus("Could not remember your theme on this device.", true);
    }
  });

  exportButton.addEventListener("click", exportData);
  importButton.addEventListener("click", function () {
    importFile.click();
  });
  importFile.addEventListener("change", function () {
    var file = importFile.files[0];
    importFile.value = "";
    if (file) {
      importData(file);
    }
  });

  budgetInput.addEventListener("input", function () {
    var raw = budgetInput.value.trim();
    var budget = parseAmount(raw);
    if (raw !== "" && (budget.kind !== "ok" || !Number.isSafeInteger(toPaise(budget.amount)))) {
      budgetError.textContent = "Enter a valid budget greater than zero. Your last saved budget is unchanged.";
      budgetError.hidden = false;
      budgetInput.setAttribute("aria-invalid", "true");
      return;
    }
    budgetError.hidden = true;
    budgetInput.removeAttribute("aria-invalid");
    try {
      if (raw === "") {
        localStorage.removeItem(BUDGET_KEY);
        monthlyBudget = null;
      } else {
        localStorage.setItem(BUDGET_KEY, JSON.stringify(budget.amount));
        monthlyBudget = budget.amount;
      }
    } catch (err) {
      budgetError.textContent = "Could not save the budget on this device.";
      budgetError.hidden = false;
    }
    renderSummary(filteredTransactions());
  });

  monthSelect.addEventListener("change", function () {
    var items = filteredTransactions();
    renderSummary(items);
    renderBars(items);
    renderList(items);
  });

  listEl.addEventListener("click", function (event) {
    var button = event.target.closest("button.delete-btn");
    if (!button || !listEl.contains(button)) {
      return;
    }
    var id = button.dataset.id;
    state = state.filter(function (item) {
      return item.id !== id;
    });
    save();
    render();
  });

  load();
  loadBudget();
  loadTheme();
  setCategories(selectedType(), false);
  dateInput.value = todayISO();
  render();
})();
