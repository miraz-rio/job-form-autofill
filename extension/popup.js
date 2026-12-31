const status = document.getElementById("status");
const fillButton = document.getElementById("fill");

async function savedProfile() {
  const { profile } = await chrome.storage.local.get("profile");
  return { ...DEFAULT_PROFILE, ...profile };
}

savedProfile().then((p) => (document.getElementById("who").textContent = p.name));

function show(title, problems = [], note = "", error = false) {
  status.textContent = "";
  status.className = error ? "error" : "";
  status.appendChild(document.createElement("strong")).textContent = title;
  if (problems.length) {
    const list = status.appendChild(document.createElement("ul"));
    for (const problem of problems) list.appendChild(document.createElement("li")).textContent = problem;
  }
  if (note) status.appendChild(document.createElement("div")).textContent = note;
}

async function runInPage(func, args = []) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const target = { tabId: tab.id, allFrames: true };
  await chrome.scripting.executeScript({ target, files: ["content.js"] });
  const results = await chrome.scripting.executeScript({ target, func, args });
  return results.map((r) => r.result).filter(Boolean);
}

async function handle(action) {
  show("কাজ চলছে...");
  fillButton.disabled = true;
  try {
    await action();
  } catch (error) {
    show("এই পেজে কাজ করা যায়নি", [], error.message, true);
  }
  fillButton.disabled = false;
}

fillButton.onclick = () =>
  handle(async () => {
    const profile = await savedProfile();
    if (!profile.name) return show("আগে তথ্য দিন", [], "\"আমার তথ্য\" খুলে পূরণ করে সেভ করুন।", true);
    const results = await runInPage((p) => window.JobFiller.fill(p), [profile]);
    const filled = results.reduce((sum, r) => sum + r.filled, 0);
    const problems = results.flatMap((r) => r.problems);
    if (!filled) return show("কোনো ঘর পাওয়া যায়নি", problems, "আবেদন ফর্মের পেজ খুলে আবার চাপুন।", true);
    show(`✔ ${filled} টি ঘর পূরণ হয়েছে`, problems, problems.length ? "কমলা ঘরগুলো নিজে বেছে নিন।" : "সাবমিট করার আগে মিলিয়ে নিন।");
  });

document.getElementById("edit").onclick = () => chrome.runtime.openOptionsPage();

document.getElementById("inspect").onclick = () =>
  handle(async () => {
    const results = await runInPage(() => window.JobFiller.inspect());
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([JSON.stringify(results.flat(), null, 2)], { type: "application/json" }));
    link.download = "form-structure.json";
    link.click();
    show("form-structure.json ডাউনলোড হয়েছে");
  });
