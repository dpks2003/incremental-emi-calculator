// =======================
// Mode switching
// =======================
const modeRadios = document.querySelectorAll('input[name="mode"]');
const continuousBox = document.getElementById('continuousBox');
const customBox = document.getElementById('customBox');
const goalBox = document.getElementById('goalBox');

modeRadios.forEach(r => {
  r.addEventListener('change', () => {
    continuousBox.style.display = (r.value === 'continuous') ? 'block' : 'none';
    customBox.style.display = (r.value === 'custom') ? 'block' : 'none';
    goalBox.style.display = (r.value === 'goal') ? 'block' : 'none';
  });
});

// =======================
// Custom Increment Rows
// =======================
const incrementTable = document.getElementById("incrementTable");
document.getElementById("addIncrementRow").addEventListener("click", () => {
  const row = document.createElement("div");
  row.className = "increment-row";
  row.innerHTML = `
    <input type="number" placeholder="Year (e.g. 3)" class="inc-year" />
    <input type="number" placeholder="Increment (₹/% e.g. 2000)" class="inc-value" />
    <select class="inc-type">
      <option value="flat">Flat ₹</option>
      <option value="percent">Percent %</option>
    </select>
    <button type="button" class="remove-btn">✖</button>
  `;
  incrementTable.appendChild(row);
  row.querySelector(".remove-btn").addEventListener("click", () => row.remove());
});

function getCustomSchedule() {
  const schedule = {};
  incrementTable.querySelectorAll(".increment-row").forEach(r => {
    const y = parseInt(r.querySelector(".inc-year").value);
    const val = parseFloat(r.querySelector(".inc-value").value);
    const type = r.querySelector(".inc-type").value;
    if (!isNaN(y) && !isNaN(val)) {
      schedule[y] = { value: val, type };
    }
  });
  return schedule;
}

// =======================
// Core EMI Simulation
// =======================
function incrementalEMI(principal, annualRate, startEmi, schedule, continuous) {
  const monthlyRate = annualRate / 12 / 100;
  let balance = principal, totalInterest = 0, month = 0, year = 0;
  let currentEmi = startEmi;
  const monthsArr = [], balanceArr = [], emiArr = [], yearlyData = [];
  let yearlyInterest = 0, yearlyPrincipal = 0, monthsInYear = 0;

  while (balance > 0 && month < 1200) {
    const interest = balance * monthlyRate;
    let principalPayment = currentEmi - interest;
    if (principalPayment > balance) principalPayment = balance;
    balance -= principalPayment;
    totalInterest += interest;
    month++;
    monthsInYear++;

    monthsArr.push(month);
    balanceArr.push(balance);
    emiArr.push(currentEmi);
    yearlyInterest += interest;
    yearlyPrincipal += principalPayment;

    if (month % 12 === 0 || balance <= 0) {
      year++;
      let label = `${year}`;
      if (balance <= 0 && monthsInYear < 12) label += ` (${monthsInYear} months)`;
      yearlyData.push({ year: label, emi: currentEmi, interestPaid: yearlyInterest, principalPaid: yearlyPrincipal, balance });
      yearlyInterest = 0; yearlyPrincipal = 0; monthsInYear = 0;

      // Apply increments
      if (continuous.active && year <= continuous.years) {
        if (continuous.type === "flat") currentEmi += continuous.value;
        else currentEmi *= (1 + continuous.value / 100);
      } else if (schedule[year]) {
        const { value, type } = schedule[year];
        if (type === "flat") currentEmi += value;
        else currentEmi *= (1 + value / 100);
      }
    }
  }

  return { monthsArr, balanceArr, emiArr, totalInterest, totalPayment: totalInterest + principal, month, yearlyData };
}

function simulateFixedEMI(P, R, E) {
  const monthlyRate = R / 12 / 100;
  let balance = P, totalInterest = 0, month = 0;
  while (balance > 0 && month < 1200) {
    const interest = balance * monthlyRate;
    let principalPayment = E - interest;
    if (principalPayment > balance) principalPayment = balance;
    balance -= principalPayment;
    totalInterest += interest;
    month++;
  }
  return { totalInterest, month };
}

// =======================
// Goal-Based Reverse EMI Solver
// =======================
function findRequiredIncrement(P, R, E, targetYears, targetMonths, type="flat") {
  const goalMonths = targetYears * 12 + targetMonths;
  let inc = 0, step = (type === "flat") ? 100 : 0.5;
  let lastResult = null;

  for (let i = 0; i < 1000; i++) {
    const res = incrementalEMI(P, R, E, {}, { active: true, type, value: inc, years: 50 });
    if (res.month <= goalMonths) { lastResult = inc; break; }
    inc += step;
  }
  return lastResult;
}

// =======================
// CSV Export
// =======================
function createCSV(data) {
  const headers = ["Year", "EMI (₹)", "Interest Paid (₹)", "Principal Paid (₹)", "Remaining Balance (₹)"];
  const rows = data.map(y => [y.year, y.emi.toFixed(2), y.interestPaid.toFixed(2), y.principalPaid.toFixed(2), y.balance.toFixed(2)]);
  const csv = [headers, ...rows].map(e => e.join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "emi_breakdown.csv";
  a.click();
}

// =======================
// Main Calculate Handler
// =======================
document.getElementById("calcBtn").addEventListener("click", () => {
  const P = parseFloat(document.getElementById("principal").value);
  const R = parseFloat(document.getElementById("rate").value);
  const E = parseFloat(document.getElementById("emi").value);
  const mode = document.querySelector('input[name="mode"]:checked').value;

  let schedule = {}, continuous = { active: false };

  if (mode === "continuous") {
    continuous = {
      active: true,
      type: document.getElementById("incrementType").value,
      value: parseFloat(document.getElementById("incrementValue").value),
      years: parseInt(document.getElementById("incrementYears").value)
    };
  } else if (mode === "custom") {
    schedule = getCustomSchedule();
  } else if (mode === "goal") {
    const type = document.getElementById("goalType").value;
    const targetYears = parseInt(document.getElementById("goalYears").value);
    const targetMonths = parseInt(document.getElementById("goalMonths").value);
    const reqInc = findRequiredIncrement(P, R, E, targetYears, targetMonths, type);

    if (reqInc === null) {
      alert("Could not find an increment to meet your goal. Try a longer period or higher EMI.");
      return;
    }

    continuous = { active: true, type, value: reqInc, years: 50 };
    document.getElementById("summary").innerHTML = `
      🎯 To finish in ${targetYears}y ${targetMonths}m:<br>
      ➕ Increase EMI by <b>${type === 'flat' ? '₹' + reqInc.toFixed(0) : reqInc.toFixed(2) + '%'}</b> per year.<br><br>
    `;
  }

  const inc = incrementalEMI(P, R, E, schedule, continuous);
  const fix = simulateFixedEMI(P, R, E);

  const years = Math.floor(inc.month / 12);
  const rem = inc.month % 12;
  const interestSaved = fix.totalInterest - inc.totalInterest;
  const monthsSaved = fix.month - inc.month;

  document.getElementById("summary").innerHTML += `
    <b>Total Duration:</b> ${years} years ${rem} months<br>
    <b>Total Interest Paid:</b> ₹${inc.totalInterest.toFixed(2)}<br>
    <b>Total Amount Paid:</b> ₹${inc.totalPayment.toFixed(2)}<br>
    <b>Interest Saved vs Fixed EMI:</b> ₹${interestSaved.toFixed(2)}<br>
    <b>Loan Paid Off:</b> ${monthsSaved} months earlier
  `;

  // Yearly breakdown
  const tbody = document.querySelector("#breakdownTable tbody");
  tbody.innerHTML = "";
  inc.yearlyData.forEach(row => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${row.year}</td>
      <td>${row.emi.toFixed(2)}</td>
      <td>${row.interestPaid.toFixed(2)}</td>
      <td>${row.principalPaid.toFixed(2)}</td>
      <td>${row.balance.toFixed(2)}</td>
    `;
    tbody.appendChild(tr);
  });

  // CSV button
  document.getElementById("csvBtn").style.display = "inline-block";
  document.getElementById("csvBtn").onclick = () => createCSV(inc.yearlyData);

  // Charts
  const ctx1 = document.getElementById("chartBalance");
  if (window.chart1) window.chart1.destroy();
  window.chart1 = new Chart(ctx1, {
    type: "line",
    data: {
      labels: inc.monthsArr,
      datasets: [
        { label: "Incremental EMI - Remaining Balance", data: inc.balanceArr, borderColor: "#0078ff", fill: false },
        { label: "Fixed EMI - Approx Balance", data: Array.from({ length: fix.month }, (_, i) => P - (P / fix.month) * i), borderColor: "#ff9900", fill: false }
      ]
    }
  });

  const ctx2 = document.getElementById("chartBreakdown");
  if (window.chart2) window.chart2.destroy();
  window.chart2 = new Chart(ctx2, {
    type: "bar",
    data: {
      labels: inc.yearlyData.map(y => y.year),
      datasets: [
        { label: "Interest Paid", data: inc.yearlyData.map(y => y.interestPaid), backgroundColor: "#ff6b6b" },
        { label: "Principal Paid", data: inc.yearlyData.map(y => y.principalPaid), backgroundColor: "#6bcf63" }
      ]
    },
    options: { responsive: true, scales: { x: { stacked: true }, y: { stacked: true } } }
  });
});
