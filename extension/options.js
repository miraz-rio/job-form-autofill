const form = document.getElementById("form");
const status = document.getElementById("status");
let profile = {};

const addressFields = [["careof", "Care Of"], ["village", "Village/Road/House/Flat"], ["district", "District"],
  ["upazila", "Upazila/P.S."], ["post", "Post Office"], ["postcode", "Post Code"]];
const education = [["exam", "Examination"], ["board", "Board/University"], ["roll", "Roll"],
  ["result_type", "Result Type"], ["result", "Result (GPA/CGPA)"], ["group", "Group/Subject"], ["year", "Passing Year"]];
const prefixed = (prefix, list) => list.map(([k, label]) => [`${prefix}_${k}`, label]);

const GROUPS = [
  ["ব্যক্তিগত তথ্য", [["name", "Applicant's Name"], ["name_bn", "আবেদনকারীর নাম"], ["father", "Father's Name"],
    ["father_bn", "পিতার নাম"], ["mother", "Mother's Name"], ["mother_bn", "মাতার নাম"], ["dob", "Date of Birth"],
    ["nationality", "Nationality"], ["religion", "Religion"], ["gender", "Gender"], ["nid", "National ID"],
    ["breg", "Birth Registration"], ["passport", "Passport ID"], ["marital", "Marital Status"],
    ["spouse", "Spouse Name"], ["mobile", "Mobile Number"], ["email", "Email"], ["quota", "Quota"],
    ["dep_status", "Departmental Status"], ["freedom_fighter", "Freedom Fighter Status"],
    ["ethnic", "Ethnic Minority (Yes/No)"], ["handicapped", "Physically Handicapped (Yes/No)"],
    ["exam_centre", "Exam Centre"], ["address_bn", "যোগাযোগের ঠিকানা (বাংলায়)"]]],
  ["বর্তমান ঠিকানা", prefixed("present", addressFields)],
  ["স্থায়ী ঠিকানা", prefixed("permanent", addressFields)],
  ["SSC / সমমান", prefixed("ssc", [...education, ["reg", "Registration No"]])],
  ["HSC / সমমান", prefixed("hsc", [...education, ["reg", "Registration No"]])],
  ["Graduation", prefixed("gra", [...education, ["duration", "Duration (Years)"]])],
  ["Masters", prefixed("mas", [...education, ["duration", "Duration (Years)"]])],
];

// টাইপ করার সময় সাজেশন; চাইলে অন্য কিছুও লেখা যায়
const SUGGESTIONS = {
  religion: ["Islam", "Hinduism", "Buddhism", "Christianity", "Other"],
  gender: ["Male", "Female", "Third Gender"],
  marital: ["Single", "Married"],
  quota: ["Not Applicable", "Child of Freedom Fighter", "Physically Challenged", "Ethnic Minority"],
  freedom_fighter: ["None", "Children of Freedom Fighter", "Children of Martyred Freedom Fighter"],
  ethnic: ["Yes", "No"],
  handicapped: ["Yes", "No"],
  exam_centre: ["Dhaka", "Rajshahi", "Chittagong", "Khulna", "Barisal", "Sylhet", "Rangpur", "Mymensingh"],
};

function addSection(title, id) {
  const section = form.appendChild(document.createElement("section"));
  section.id = id;
  section.appendChild(document.createElement("h2")).textContent = title;
  const link = document.getElementById("nav").appendChild(document.createElement("a"));
  link.href = `#${id}`;
  link.textContent = title;
  return section;
}

function render() {
  form.textContent = "";
  document.getElementById("nav").textContent = "";
  GROUPS.forEach(([title, fields], index) => {
    const set = addSection(title, `group${index}`);
    for (const [key, text] of fields) {
      const label = set.appendChild(document.createElement("label"));
      label.append(text);
      const input = label.appendChild(document.createElement("input"));
      input.type = key === "dob" ? "date" : "text";
      input.value = profile[key] || "";
      input.placeholder = "খালি";
      input.oninput = () => {
        profile[key] = input.value.trim();
        status.textContent = "পরিবর্তন সেভ করা হয়নি";
      };
      if (SUGGESTIONS[key]) {
        const list = label.appendChild(document.createElement("datalist"));
        list.id = `list_${key}`;
        for (const value of SUGGESTIONS[key]) list.appendChild(new Option(value));
        input.setAttribute("list", list.id);
      }
    }
  });
  const set = addSection("ছবি ও স্বাক্ষর", "images");
  imageField(set, "photo", "ছবি (300×300)", 300, 300, 100);
  imageField(set, "signature", "স্বাক্ষর (300×80)", 300, 80, 60);
}

// Teletalk এর মাপে ছবি ছোট করা। অনুপাত না মিললে সাদা জায়গা থাকবে।
async function resize(file, width, height, maxKB) {
  const image = await createImageBitmap(file);
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  const scale = Math.min(width / image.width, height / image.height);
  const w = image.width * scale;
  const h = image.height * scale;
  context.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
  let quality = 0.95;
  let url = canvas.toDataURL("image/jpeg", quality);
  while (url.length * 0.75 > maxKB * 1024 && quality > 0.3) url = canvas.toDataURL("image/jpeg", (quality -= 0.05));
  return url;
}

function imageField(parent, key, text, width, height, maxKB) {
  const label = parent.appendChild(document.createElement("label"));
  label.append(text);
  const input = label.appendChild(document.createElement("input"));
  input.type = "file";
  input.accept = "image/*";
  const preview = label.appendChild(document.createElement("img"));
  preview.className = "preview";
  preview.hidden = !profile[key];
  if (profile[key]) preview.src = profile[key];
  input.onchange = async () => {
    if (!input.files[0]) return;
    profile[key] = await resize(input.files[0], width, height, maxKB);
    preview.src = profile[key];
    preview.hidden = false;
    status.textContent = "ছবি যোগ হয়েছে — সেভ করুন।";
  };
}

document.getElementById("save").onclick = async () => {
  await chrome.storage.local.set({ profile });
  status.textContent = "সেভ হয়েছে।";
};

document.getElementById("export").onclick = () => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(profile, null, 2)], { type: "application/json" }));
  link.download = "my-job-profile.json";
  link.click();
};

const file = document.getElementById("file");
document.getElementById("import").onclick = () => file.click();
file.onchange = async () => {
  try {
    profile = { ...DEFAULT_PROFILE, ...JSON.parse(await file.files[0].text()) };
    render();
    status.textContent = "ব্যাকআপ আনা হয়েছে — সেভ করুন।";
  } catch {
    status.textContent = "ফাইলটা পড়া যায়নি।";
  }
  file.value = "";
};

chrome.storage.local.get("profile").then((saved) => {
  profile = { ...DEFAULT_PROFILE, ...saved.profile };
  render();
});
