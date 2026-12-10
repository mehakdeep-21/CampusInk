(function(){
const AUTHORS = [
  { name: "Aarav Rane", username: "aarav_rane", department: "Computer Science", year: "Year 3",
    bio: "Systems programming, mostly Rust. Currently arguing with the borrow checker.",
    skills: ["Rust", "C++", "Systems"], interests: ["Compilers", "Performance"] },
  { name: "Meera Kulkarni", username: "meera_k", department: "AI & Data Science", year: "Year 2",
    bio: "Building small models that solve small problems. Occasionally they work.",
    skills: ["PyTorch", "Python", "CV"], interests: ["ML", "Robotics"] },
  { name: "Sara Bhatt", username: "sara_bhatt", department: "Biotechnology", year: "Year 4",
    bio: "Fourth-year biotech. I read papers so you do not have to.",
    skills: ["Lab work", "R", "Writing"], interests: ["Genomics", "Science comms"] },
  { name: "Ishaan Qureshi", username: "ishaan_q", department: "Mechanical", year: "Year 2",
    bio: "Tech fest organiser. Ask me about spreadsheets and regret.",
    skills: ["CAD", "Project mgmt"], interests: ["Events", "Robotics"] },
  { name: "Tanvi Nair", username: "tanvi_nair", department: "Design", year: "Year 3",
    bio: "Interface design and typography. Redesigning things nobody asked me to.",
    skills: ["Figma", "Type", "Motion"], interests: ["Design systems", "Editorial"] },
  { name: "Dev Varma", username: "dev_varma", department: "Civil", year: "Year 1",
    bio: "First year. Camera in one hand, concrete textbook in the other.",
    skills: ["Photography", "Lightroom"], interests: ["Architecture", "Film"] },
];
const COVER = (id) =>
  `https://images.unsplash.com/photo-${id}?w=1200&q=80&auto=format&fit=crop`;
const COVERS = {
  "I Rewrote My Semester Project in Rust and Learned to Read Errors":
    [COVER("1517180102446-f3ece451e9d8"), "A laptop screen filled with code"],
  "We Trained a Model on the Canteen Queue. It Beat Our Guesses.":
    [COVER("1555949963-aa79dcee981c"), "Lines of machine-learning code on a monitor"],
  "How to Read a Paper Without Losing Your Whole Weekend":
    [COVER("1532012197267-da84d127e765"), "Stacked open books on a desk"],
  "Inside the 72 Hours That Built This Year's Tech Fest":
    [COVER("1523240795612-9a054b0db644"), "A crowd at a busy event"],
  "Our Department Website Was Ugly. So We Redesigned It in Public.":
    [COVER("1517245386807-bb43f82c33c4"), "A designer sketching interface layouts"],
  "Campus at 5AM: A Photo Essay Nobody Asked For":
    [COVER("1461749280684-dccba630e2f6"), "Empty campus walkway at dawn"],
  "Git Merge Conflicts, Explained With Group Assignments":
    [COVER("1504384308090-c894fdcc538d"), "A terminal showing a git history"],
  "The Hostel Wi-Fi Is Fine. Your Router Placement Isn't.":
    [COVER("1451187580459-43490279c0fa"), "Network lights glowing in the dark"],
  "My First Rejected Abstract, and the Reviewer Comments in Full":
    [COVER("1434030216411-0b793f4b4173"), "A student writing notes in a lecture hall"],
  "We Lost the Final by One Point. Here's the Tape.":
    [COVER("1546519638-68e109498ffc"), "A basketball court during a game"],
};
const POSTS = [
  {
    author: "aarav_rane", category: "Programming",
    title: "I Rewrote My Semester Project in Rust and Learned to Read Errors",
    tags: ["rust", "memory-safety", "learning"],
    gradient: { c1: "#8B5CF6", c2: "#4DA8FF", c3: "#D946EF" },
    body: `<p>Three weeks of fighting the borrow checker taught me more about memory than two years of lectures did. This is the mental model that finally made it click.</p>
<h2>The thing nobody told me</h2>
<p>Ownership is not a rule the compiler enforces on you. It is a description of something that was always true about your program — Rust just refuses to let you lie about it.</p>
<p>In C, when I passed a pointer to a function, I was making a promise: that the memory would still be valid when the function used it. I made that promise constantly and I had no idea I was making it.</p>
<h2>Three rules that replaced fifty</h2>
<ul><li>Every value has exactly one owner.</li><li>When the owner goes out of scope, the value is dropped.</li><li>You can borrow a value, but not outlive it.</li></ul>
<p>That is the whole thing. Everything else — lifetimes, <code>&amp;mut</code>, <code>Rc</code> — is bookkeeping in service of those three lines.</p>
<h2>Where I actually got stuck</h2>
<pre><code class="language-rust">// This does not compile, and it took me a day to see why.
let mut items = vec![1, 2, 3];
for item in &amp;items {
    items.push(item * 2);   // borrowed here, mutated here
}</code></pre>
<p>I was iterating over a borrow of the vector while trying to mutate it. In C++ this compiles, runs, and corrupts memory when the vector reallocates. Rust simply refuses.</p>
<p>That was the moment it stopped feeling like the compiler was being difficult, and started feeling like it was catching a bug I would have shipped.</p>`,
  },
  {
    author: "meera_k", category: "Artificial Intelligence",
    title: "We Trained a Model on the Canteen Queue. It Beat Our Guesses.",
    tags: ["machine-learning", "computer-vision", "campus"],
    gradient: { c1: "#D946EF", c2: "#F59E0B", c3: "#8B5CF6" },
    body: `<p>A weekend hackathon, one borrowed webcam, and roughly forty thousand frames later, lunch became predictable.</p>
<h2>The problem</h2>
<p>The canteen queue at 12:40 is either four people or forty, and there is no way to know from the third floor. Everyone has a theory. Nobody has data.</p>
<h2>What we built</h2>
<p>A camera pointed at the entrance, a small detection model counting heads, and a chart. That is it. No cloud, no GPU, one Raspberry Pi that got warm.</p>
<h2>What surprised us</h2>
<p>Our human guesses about peak time were wrong by nearly twenty minutes. Everyone believed the rush was 1:00pm. It is 12:35, and it is caused by a single lecture block letting out early.</p>
<p>The model was not clever. It counted people. The value was entirely in having a number instead of an argument.</p>`,
  },
  {
    author: "sara_bhatt", category: "Research",
    title: "How to Read a Paper Without Losing Your Whole Weekend",
    tags: ["research", "study-skills", "papers"],
    gradient: { c1: "#00E676", c2: "#4DA8FF", c3: "#8B5CF6" },
    body: `<p>The three-pass method, adapted for people who also have four assignments due on Monday.</p>
<h2>Pass one — five minutes</h2>
<p>Title, abstract, section headings, conclusions. Look at every figure. Do not read a single body paragraph. At the end you should be able to say what the paper claims and whether you care.</p>
<p>Most papers stop here. That is not failure — that is the method working.</p>
<h2>Pass two — one hour</h2>
<p>Read the body, ignore the proofs. Mark anything you do not understand rather than stopping to fix it. Write a four-sentence summary in your own words.</p>
<h2>Pass three — as long as it takes</h2>
<p>Only for papers you need to build on. Reconstruct the work: make the same assumptions, follow the same steps, and note where you would have done something different.</p>
<p>I did pass three exactly twice last year. Both times it was worth the day it cost.</p>`,
  },
  {
    author: "ishaan_q", category: "Campus News",
    title: "Inside the 72 Hours That Built This Year's Tech Fest",
    tags: ["events", "campus", "behind-the-scenes"],
    gradient: { c1: "#F59E0B", c2: "#D946EF", c3: "#4DA8FF" },
    body: `<p>Nine stages, three thousand visitors, and one spreadsheet holding the entire thing together.</p>
<h2>Thursday</h2>
<p>The trucks arrived six hours late. We had budgeted two hours of slack. Everything downstream of that moment was improvisation.</p>
<h2>Friday</h2>
<p>The main stage audio failed during soundcheck. A second-year from Electronics fixed it with a cable she had brought from home for unrelated reasons. Her name is on nothing official. It should be.</p>
<h2>What I would change</h2>
<p>The spreadsheet was the single point of failure and also the single reason it worked. Next year it needs to be something four people can edit without breaking each other's rows.</p>`,
  },
  {
    author: "tanvi_nair", category: "Design",
    title: "Our Department Website Was Ugly. So We Redesigned It in Public.",
    tags: ["design", "typography", "critique"],
    gradient: { c1: "#4DA8FF", c2: "#8B5CF6", c3: "#00E676" },
    body: `<p>Every critique, every rejected mockup, and the one decision that changed everything.</p>
<h2>Starting from the problem</h2>
<p>The old site was not ugly because of its colours. It was ugly because nothing on it had a clear priority. Fourteen links in the header, all the same size, all equally important, which means none of them were.</p>
<h2>The decision that mattered</h2>
<p>We cut the header to four items. Everything else moved into the page body where it could be given context. Contrast is not decoration — it is how you tell someone what matters.</p>
<h2>Working in public</h2>
<p>We posted every iteration. Three professors told us we were wrong. Two of them were right, and the site is better for it.</p>`,
  },
  {
    author: "dev_varma", category: "Photography",
    title: "Campus at 5AM: A Photo Essay Nobody Asked For",
    tags: ["photography", "campus", "essay"],
    gradient: { c1: "#8B5CF6", c2: "#00E676", c3: "#D946EF" },
    body: `<p>Empty corridors, the security guard's cat, and light you only get once a day.</p>
<h2>Why 5am</h2>
<p>Because between five and six the campus belongs to nobody, and buildings look like the drawings they came from. By seven it is a place where people are late for things.</p>
<h2>What I learned about light</h2>
<p>The blue hour is not blue because the sky is blue. It is blue because the only light reaching you is scattered — the sun is still below the horizon and you are photographing atmosphere rather than illumination.</p>
<p>Practically: everything is soft, nothing has a hard shadow, and you need a tripod or a very steady hand.</p>`,
  },
  {
    author: "aarav_rane", category: "Programming",
    title: "Git Merge Conflicts, Explained With Group Assignments",
    tags: ["git", "collaboration", "beginners"],
    gradient: { c1: "#4DA8FF", c2: "#8B5CF6", c3: "#0EA5E9" },
    body: `<p>If you have ever had four people editing one document at 11pm, you already understand branching. You just do not know it yet.</p>
<h2>The document you all share</h2>
<p>A branch is a copy of the document that only you can see. You edit it freely. Nobody else is affected. This is the entire idea.</p>
<h2>What a conflict actually is</h2>
<p>A conflict is not an error. It is Git saying: two people changed the same paragraph, and I refuse to guess which one you meant.</p>
<pre><code class="language-text">&lt;&lt;&lt;&lt;&lt;&lt;&lt; HEAD
the version currently on the branch
=======
the version you are merging in
&gt;&gt;&gt;&gt;&gt;&gt;&gt; feature/intro</code></pre>
<p>Delete the markers, keep the text you want, commit. That is the whole resolution.</p>`,
  },
  {
    author: "meera_k", category: "Technology",
    title: "The Hostel Wi-Fi Is Fine. Your Router Placement Isn't.",
    tags: ["networking", "campus", "data"],
    gradient: { c1: "#4DA8FF", c2: "#8B5CF6", c3: "#D946EF" },
    body: `<p>I mapped signal strength across two floors with a phone app and a lot of walking. The results were embarrassing.</p>
<h2>Method</h2>
<p>Fifty measurement points, three readings each, averaged. Roughly two hours of looking suspicious in corridors.</p>
<h2>Findings</h2>
<p>The dead zone everyone complains about on the second floor is not distance. It is a single reinforced concrete column between the access point and half the rooms.</p>
<p>Moving the AP three metres would fix it. Nobody has moved it because nobody could point at a reason. Now there is a chart.</p>`,
  },
  {
    author: "sara_bhatt", category: "Research",
    title: "My First Rejected Abstract, and the Reviewer Comments in Full",
    tags: ["research", "failure", "peer-review"],
    gradient: { c1: "#4DA8FF", c2: "#00E676", c3: "#D946EF" },
    body: `<p>Publishing the feedback felt awful for about a day. Then four juniors messaged me about their own rejections.</p>
<h2>The comments</h2>
<p>Reviewer 2 said my methods section did not let anyone reproduce the work. Reviewer 2 was correct. I had written it as a narrative of what I did rather than a protocol someone could follow.</p>
<h2>What I changed</h2>
<p>I rewrote the methods as numbered steps with exact quantities and equipment. It is duller to read and vastly more useful.</p>
<h2>Why post this</h2>
<p>Because the version of this that stays private makes everyone think rejection is rare. It is not rare. It is the median outcome.</p>`,
  },
  {
    author: "tanvi_nair", category: "Sports",
    title: "We Lost the Final by One Point. Here's the Tape.",
    tags: ["basketball", "analysis", "campus"],
    gradient: { c1: "#00E676", c2: "#4DA8FF", c3: "#8B5CF6" },
    body: `<p>A brutally honest breakdown of the last four minutes, written by the person who missed the free throw.</p>
<h2>Minute 36</h2>
<p>We were up six and switched to a zone defence we had practised twice. That is the decision the game turned on, not the free throw.</p>
<h2>Minute 39</h2>
<p>I missed. It happens. The interesting question is why we needed that point at all, and the answer is three minutes earlier.</p>
<h2>What the tape shows</h2>
<p>Our spacing collapsed the moment we started protecting a lead instead of playing. You can see it — everyone drifts toward the ball.</p>`,
  },
];
const COMMENTS = [
  "This is the explanation I needed two semesters ago. Saving it.",
  "Genuinely useful. The second section changed how I think about this.",
  "Disagree with one part but the writing is excellent.",
  "Came for the title, stayed for the methodology. More of this please.",
  "I tried this and it worked. Thanks for writing it up properly.",
  "The honesty here is rare. Respect for posting the failure too.",
];
const CATEGORIES = [
  { name: "Programming", icon: "fa-solid fa-code", colour: "#4DA8FF", order: 1 },
  { name: "Artificial Intelligence", icon: "fa-solid fa-brain", colour: "#8B5CF6", order: 2 },
  { name: "Campus News", icon: "fa-solid fa-bullhorn", colour: "#F59E0B", order: 3 },
  { name: "Technology", icon: "fa-solid fa-microchip", colour: "#D946EF", order: 4 },
  { name: "Sports", icon: "fa-solid fa-basketball", colour: "#00E676", order: 5 },
  { name: "Research", icon: "fa-solid fa-flask", colour: "#4DA8FF", order: 6 },
  { name: "Photography", icon: "fa-solid fa-camera-retro", colour: "#F59E0B", order: 7 },
  { name: "Design", icon: "fa-solid fa-pen-ruler", colour: "#8B5CF6", order: 8 },
];
const THEMES = [
  {
    key: "dark",
    label: "Dark",
    description: "The default — near-black with violet bleed.",
    order: 1,
    preview: { from: "#0A0A0A", to: "#8B5CF6" },
    tokens: {
      "--bg-0": "#050505", "--bg-1": "#0a0a0a", "--bg-2": "#111111", "--bg-3": "#17171b",
      "--text": "#f8fafc", "--muted": "#94a3b8", "--faint": "#7a8aa3",
      "--blue": "#4da8ff", "--purple": "#8b5cf6", "--pink": "#d946ef",
      "--emerald": "#00e676", "--orange": "#f59e0b",
      "--glass": "rgba(255,255,255,0.035)", "--glass-strong": "rgba(255,255,255,0.06)",
      "--stroke": "rgba(255,255,255,0.09)", "--stroke-strong": "rgba(255,255,255,0.16)",
    },
  },
  {
    key: "light",
    label: "Light",
    description: "Paper white with the same accent family.",
    isLight: true,
    order: 2,
    preview: { from: "#FFFFFF", to: "#8B5CF6" },
    tokens: {
      "--bg-0": "#ffffff", "--bg-1": "#f6f7fb", "--bg-2": "#eef0f6", "--bg-3": "#e5e8f0",
      "--text": "#0b1020", "--muted": "#475569", "--faint": "#5b6880",
      "--blue": "#1d7fe0", "--purple": "#6d3fd4", "--pink": "#c026d3",
      "--emerald": "#059669", "--orange": "#c2740a",
      "--glass": "rgba(11,16,32,0.035)", "--glass-strong": "rgba(11,16,32,0.06)",
      "--stroke": "rgba(11,16,32,0.12)", "--stroke-strong": "rgba(11,16,32,0.22)",
    },
  },
  {
    key: "midnight",
    label: "Midnight",
    description: "Deep navy, cooler and quieter than Dark.",
    order: 3,
    preview: { from: "#070B18", to: "#3B82F6" },
    tokens: {
      "--bg-0": "#05070f", "--bg-1": "#080c18", "--bg-2": "#0d1322", "--bg-3": "#131a2c",
      "--text": "#eef2ff", "--muted": "#9aa8c7", "--faint": "#7e8cad",
      "--blue": "#60a5fa", "--purple": "#818cf8", "--pink": "#c084fc",
      "--emerald": "#34d399", "--orange": "#fbbf24",
      "--glass": "rgba(226,232,255,0.04)", "--glass-strong": "rgba(226,232,255,0.07)",
      "--stroke": "rgba(226,232,255,0.10)", "--stroke-strong": "rgba(226,232,255,0.18)",
    },
  },
  {
    key: "ocean",
    label: "Ocean",
    description: "Teal and deep water blues.",
    order: 4,
    preview: { from: "#04141A", to: "#14B8A6" },
    tokens: {
      "--bg-0": "#03110f", "--bg-1": "#051a18", "--bg-2": "#082523", "--bg-3": "#0c302d",
      "--text": "#ecfeff", "--muted": "#8fc4c4", "--faint": "#74aaab",
      "--blue": "#22d3ee", "--purple": "#2dd4bf", "--pink": "#67e8f9",
      "--emerald": "#4ade80", "--orange": "#fcd34d",
      "--glass": "rgba(236,254,255,0.04)", "--glass-strong": "rgba(236,254,255,0.07)",
      "--stroke": "rgba(236,254,255,0.11)", "--stroke-strong": "rgba(236,254,255,0.20)",
    },
  },
  {
    key: "purple-neon",
    label: "Purple Neon",
    description: "High-saturation magenta and violet.",
    order: 5,
    preview: { from: "#12021F", to: "#E879F9" },
    tokens: {
      "--bg-0": "#0a0113", "--bg-1": "#12021f", "--bg-2": "#1a052c", "--bg-3": "#230a39",
      "--text": "#fdf4ff", "--muted": "#c4a5df", "--faint": "#a888c4",
      "--blue": "#a78bfa", "--purple": "#c084fc", "--pink": "#e879f9",
      "--emerald": "#5eead4", "--orange": "#fda4af",
      "--glass": "rgba(253,244,255,0.05)", "--glass-strong": "rgba(253,244,255,0.08)",
      "--stroke": "rgba(253,244,255,0.12)", "--stroke-strong": "rgba(253,244,255,0.22)",
    },
  },
];
window.SEED={AUTHORS,COVERS,POSTS,COMMENTS,CATEGORIES,THEMES};
})();
