// The site's content. Every page renders from this file.
// It is also the seed for the in-browser editor's database: keep each export a plain, serialisable value.

export interface Profile { name: string; handle: string; url: string }
export interface Site { name: string; description: string; url: string; email: string; profiles: Profile[] }
export interface Photo { file: string; thumb: string; /** Portrait photographs are letterboxed instead of cropped. */ tall: boolean }
export interface SelectedWork { title: string; summary: string; stack: string[]; img: string; w: number; h: number; link: string | null; linkLabel: string | null }
export interface Interest { name: string; kind: string; text: string }
export interface MusicEntry { /** Null for an artist. */ title: string | null; artist: string; img: string }
export interface About { bio: string[]; interests: Interest[]; music: { tracks: MusicEntry[]; artists: MusicEntry[] } }
export interface Project { title: string; category: string; summary: string; body: string; tech: string[]; img: string; w: number; h: number; link: string | null; github: string | null; featured: boolean }
export interface Role { dates: string; org: string; logo: string; role: string; team: string; place: string; current: boolean; note: string | null }
export interface Course { code: string; title: string; status: string }
export interface Award { title: string; desc: string }
export interface Activity { name: string; short?: string; logo: string; role: string }
export interface Education { school: string; logo: string; degree: string; minors: string; courses: Course[]; awards: Award[]; activities: Activity[] }
export interface Skill { name: string; /** File name of the icon the sprite was built from. */ icon: string; /** Tile index in the 9-column icon sprite. */ at: number }
export interface SkillGroup { group: string; items: Skill[] }
export interface Facts { place: string; timeZone: string; wakatime: string }

export const SITE: Site = {
  name: "Jeremy Moon",
  description: "Jeremy Moon. Senior at the University of Michigan, B.S.E. Computer Science.",
  url: "https://jeremymoon.dev",
  email: "jeremoon@umich.edu",
  profiles: [
    {
      name: "GitHub",
      handle: "github.com/jere67",
      url: "https://github.com/jere67"
    },
    {
      name: "LinkedIn",
      handle: "linkedin.com/in/jeremy-moon7",
      url: "https://www.linkedin.com/in/jeremy-moon7/"
    }
  ]
};

export const HOME: { bio: string } = {
  bio: "Hi there! I'm a senior at the University of Michigan studying CS, Math, and Business. I work on infra, distributed systems, and agentic systems, previously at Coinbase and AWS. I'm also passionate about blockchain technology, both researching protocols and trading onchain. Outside of work, you'll find me training Muay Thai/boxing. Go Blue!"
};

export const FACTS: Facts = {
  place: "Ann Arbor, MI",
  timeZone: "America/Detroit",
  wakatime: "https://wakatime.com/@jere67"
};

export const PHOTOS: Photo[] = [
  {
    file: "photo1",
    thumb: "thumb1",
    tall: false
  },
  {
    file: "photo2",
    thumb: "thumb2",
    tall: true
  },
  {
    file: "photo3",
    thumb: "thumb3",
    tall: false
  },
  {
    file: "photo4",
    thumb: "thumb4",
    tall: false
  },
  {
    file: "photo5",
    thumb: "thumb5",
    tall: true
  },
  {
    file: "photo6",
    thumb: "thumb6",
    tall: false
  },
  {
    file: "photo7",
    thumb: "thumb7",
    tall: false
  },
  {
    file: "photo8",
    thumb: "thumb8",
    tall: false
  },
  {
    file: "photo9",
    thumb: "thumb9",
    tall: false
  },
  {
    file: "photo10",
    thumb: "thumb10",
    tall: false
  }
];

export const SELECTED_WORK: SelectedWork[] = [
  {
    title: "AIMS Lab Showcase Website",
    summary: "The official site of the AIMS lab.",
    stack: [
      "Next.js",
      "Tailwind",
      "TypeScript"
    ],
    img: "project-aims-thumb",
    w: 520,
    h: 281,
    link: "https://aims-umich.com",
    linkLabel: "aims-umich.com"
  },
  {
    title: "Social Media Sentiment Analysis Dashboard",
    summary: "Real-time sentiment analysis for the clean energy transition with large language models.",
    stack: [
      "React",
      "Python",
      "FastAPI",
      "Hugging Face",
      "SQLite"
    ],
    img: "project-sentiment-thumb",
    w: 520,
    h: 280,
    link: null,
    linkLabel: null
  }
];

export const ABOUT: About = {
  bio: [
    "I am a highly disciplined and results-oriented software engineer, eager to apply my skills to high-impact projects to optimize, grow, and deliver exceptional outcomes.",
    "I am a student attending the University of Michigan pursuing a B.S.E in Computer Science while pursuing a double minor in Mathematics and Business through the Ross School of Business.",
    "I am passionate about emerging technologies in Data Science and Machine Learning. Recently, I took an interest in Web Development, building this platform to master Next.js and TypeScript."
  ],
  interests: [
    {
      name: "Blockchain & DeFi",
      kind: "Trading & Investments",
      text: "Deeply entrenched in the decentralized finance ecosystem. Designing algorithmic trading strategies and exploring the bleeding edge of Web3 architecture."
    },
    {
      name: "Boxing & Fitness",
      kind: "Athletics",
      text: "Began weightlifting at 15 and boxing at 18. Have plans to compete in professional boxing in my 20s."
    },
    {
      name: "AI Architecture",
      kind: "Research",
      text: "Currently exploring multi-agent systems, local LLM deployment, and optimizing inference latency."
    }
  ],
  music: {
    tracks: [
      {
        title: "Paper Thin (Headhunterz Remix)",
        artist: "ILLENIUM, Tom DeLonge, Angels & Airwaves",
        img: "paperthin"
      },
      {
        title: "Alive (feat RUNN) [Trivecta Remix]",
        artist: "Dabin, RUNN, Trivecta",
        img: "alive"
      },
      {
        title: "Waiting for Love",
        artist: "Avicii",
        img: "wfl"
      },
      {
        title: "Retraced",
        artist: "NURKO, HALIENE",
        img: "retraced"
      },
      {
        title: "hold my hand",
        artist: "Knock2, Sophia Gripari",
        img: "holdmyhand"
      }
    ],
    artists: [
      {
        title: null,
        artist: "Avicii",
        img: "avicii"
      },
      {
        title: null,
        artist: "ILLENIUM",
        img: "illenium"
      },
      {
        title: null,
        artist: "Dabin",
        img: "dabin"
      },
      {
        title: null,
        artist: "Seven Lions",
        img: "sevenlions"
      },
      {
        title: null,
        artist: "Knock2",
        img: "knock2"
      }
    ]
  }
};

export const PROJECT_CATEGORIES: string[] = [
  "Web Applications",
  "Data Science",
  "AI / Machine Learning",
  "Computer Science"
];

export const PROJECTS: Project[] = [
  {
    title: "AIMS Website",
    category: "Web Applications",
    summary: "The official website for the Artificial Intelligence and Multiphysics Simulations (AIMS) lab.",
    body: "The official website for the Artificial Intelligence and Multiphysics Simulations (AIMS) lab.",
    tech: [
      "Next.js",
      "Tailwind CSS",
      "TypeScript"
    ],
    img: "aims-website",
    w: 1400,
    h: 758,
    link: "https://aims-umich.com",
    github: "https://github.com/jere67/aims-website",
    featured: true
  },
  {
    title: "SpeechMaps",
    category: "Web Applications",
    summary: "An AI-powered voice interface for crash detection and optimized route rerouting.",
    body: "SpeechMaps is an innovative navigation solution that optimizes your travel routes by dynamically reconfiguring them with AI based on real-time traffic incidents. Unlike conventional GPS applications that may not promptly update route conditions, SpeechMaps allows users to report accidents directly through voice input, ensuring immediate updates to avoid congested or blocked areas and uploading the incident for all users to see who are connected to the SpeechMaps network.",
    tech: [
      "Groq AI",
      "Next.js",
      "Tailwind CSS",
      "TypeScript"
    ],
    img: "speechmaps",
    w: 1400,
    h: 759,
    link: "https://speechmaps.vercel.app/",
    github: "https://github.com/jere67/speechmaps",
    featured: true
  },
  {
    title: "Gym.ai",
    category: "Web Applications",
    summary: "",
    body: "Using Google's novel Gemini 1.5 Pro technology, Gym.ai revolutionizes the way you train. With cutting-edge AI analysis, Gym.ai allows individuals to upload their own lifting videos and get personalized feedback on your exercise form. It can help you optimize your workouts, prevent injuries, and reach your fitness goals faster.",
    tech: [
      "Gemini 1.5 Pro API",
      "React",
      "Tailwind CSS",
      "Flask"
    ],
    img: "gymai",
    w: 1400,
    h: 757,
    link: "https://pitch.com/v/googlexmhacks-xtff53",
    github: null,
    featured: false
  },
  {
    title: "Crypto Moon",
    category: "Web Applications",
    summary: "",
    body: "Crypto Moon is a website that allows users to track the top 10 cryptocurrencies by market capitalization. It provides accurate, real-time data on coin prices, market caps, 24-hour price changes, and trading volume. The app was built with Express.js for the backend, Axios for making API requests to Coingecko API, and EJS for templating. Please note the link takes a while to load.",
    tech: [
      "EJS",
      "Node.js",
      "Express.js",
      "CoinGecko API"
    ],
    img: "crypto-moon",
    w: 1400,
    h: 759,
    link: "https://crypto-moon-uetp.onrender.com/",
    github: "https://github.com/jere67/crypto-moon",
    featured: false
  },
  {
    title: "Personal Website",
    category: "Web Applications",
    summary: "",
    body: "Thank you for taking the time to visit my website and learn more about my education, projects, and skills!",
    tech: [
      "Next.js",
      "Tailwind CSS",
      "TypeScript",
      "Three.js",
      "Aceternity UI"
    ],
    img: "personal-website",
    w: 1400,
    h: 758,
    link: null,
    github: "https://github.com/jere67/personal-website",
    featured: false
  },
  {
    title: "Blog Moon",
    category: "Web Applications",
    summary: "",
    body: "Personal Blog Website. Features post creation, read, update, and delete. Styled with Bootstrap 5. Well-styled and responsive, ensuring a good user experience on both desktop and mobile devices. Created using EJS, Node.js, and Express.js. Developed my own blog API using REST and Axios. Please note the link takes a while to load.",
    tech: [
      "EJS",
      "Node.js",
      "Express.js",
      "REST API"
    ],
    img: "blog",
    w: 1400,
    h: 757,
    link: "https://blogmoon-f26g.onrender.com/",
    github: "https://github.com/jere67/blog",
    featured: false
  },
  {
    title: "Sushi Restaurant",
    category: "Web Applications",
    summary: "",
    body: "A website to promote a sushi restaurant using HTML and CSS. Modern, fully responsive HTML & CSS website with animations. My first front-end project.",
    tech: [
      "HTML5",
      "CSS3",
      "JavaScript"
    ],
    img: "sushiman",
    w: 1400,
    h: 760,
    link: "https://sushimanwebsite.netlify.app/",
    github: "https://github.com/jere67/sushiman",
    featured: false
  },
  {
    title: "Keeper App",
    category: "Web Applications",
    summary: "",
    body: "A web app like Google Jamboard. Features note creation, read, update, and delete. Created using React and Material-UI. My first React project.",
    tech: [
      "React",
      "Material UI"
    ],
    img: "keeper",
    w: 1400,
    h: 757,
    link: null,
    github: "https://github.com/jere67/blog",
    featured: false
  },
  {
    title: "Ask485",
    category: "Web Applications",
    summary: "",
    body: "A scalable full-stack search engine inspired by Google, built using a service-oriented architecture and distributed data processing. The system constructs a segmented inverted index from a large corpus of web pages using a custom MapReduce pipeline, implementing key information retrieval techniques such as tf-idf scoring, text normalization, and stopword filtering. A fleet of Index servers exposes REST APIs that compute relevance scores by combining cosine similarity with PageRank, while a Search server aggregates results across segments in parallel to deliver ranked queries in real time. The frontend provides a dynamic search interface with query input and adjustable ranking weights, backed by a SQLite database storing document metadata such as titles, URLs, and summaries.",
    tech: [
      "Python",
      "Flask",
      "MapReduce",
      "REST APIs",
      "SQLite",
      "HTML/CSS",
      "BeautifulSoup",
      "Multithreading"
    ],
    img: "ask485",
    w: 1400,
    h: 1137,
    link: null,
    github: null,
    featured: false
  },
  {
    title: "Insta485",
    category: "Web Applications",
    summary: "",
    body: "A full-stack Instagram-inspired web application rebuilt with server-side and client-side dynamic rendering. Leveraging React and asynchronous REST API calls, the app delivers a seamless user experience with features like infinite scroll, real-time likes and comments, and double-click interactions-without page reloads. The backend, powered by Flask and SQLite, exposes a robust REST API with authentication, pagination, and CRUD operations, while the frontend dynamically updates the DOM to create a highly responsive and interactive social feed.",
    tech: [
      "React",
      "JavaScript (ES6+)",
      "Flask",
      "REST APIs",
      "SQLite",
      "Webpack"
    ],
    img: "insta485",
    w: 481,
    h: 540,
    link: null,
    github: null,
    featured: false
  },
  {
    title: "Who is the ATP Superstar?",
    category: "Data Science",
    summary: "Data analysis and HistGradientBoostingClassifier model to predict ATP tour match outcomes with 92.01% accuracy.",
    body: "The Association of Tennis Professionals (ATP) is the main governing body for men's professional tennis and the ATP tour is a worldwide tour with a series of tournaments consisting of the best tennis players around the globe. In our dataset, we have 74906 matches spanning across 2000-2024. Ultimately, the question we plan to investigate further in this project is: How strongly do pre-match player statistics, such as rank, age, height, and seeding predict the match winner? This question delves into the core predictability of tennis matches based on readily available player information before the match starts. Also, it explores fundamental factors often discussed by commentators and analysts.",
    tech: [
      "Python",
      "Pandas",
      "Numpy",
      "Plotly",
      "Scikit-learn"
    ],
    img: "roger-federer",
    w: 800,
    h: 500,
    link: "https://pvarshh.github.io/tennis-prediction/",
    github: "https://github.com/pvarshh/tennis-predictor",
    featured: true
  },
  {
    title: "College Football Data Analysis and Predictive Model",
    category: "Data Science",
    summary: "",
    body: "Leveraged Pandas and NumPy to extract and clean data, ensuring consistency and handling outliers. Performed Exploratory Data Analysis (EDA) using Matplotlib to uncover hidden trends and patterns within the dataset, resulting in a 12% increase in model accuracy by identifying critical metrics and optimizing input parameters. Developed a neural network using PyTorch to predict a team's likelihood of success, achieving an 88% testing accuracy and perfectly predicting the top 3 teams in the AP CFB rankings.",
    tech: [
      "Python",
      "Pandas",
      "Numpy",
      "Matplotlib",
      "PyTorch"
    ],
    img: "cfb",
    w: 1400,
    h: 620,
    link: "https://docs.google.com/presentation/d/1JG1YpatsfPBC2xulceMwgYus-XceAORbxci4aufUXpU/edit#slide=id.p",
    github: null,
    featured: false
  },
  {
    title: "Social Media Sentiment Analysis",
    category: "AI / Machine Learning",
    summary: "Real time sentiment analysis for clean energy transition with large language models.",
    body: "This project presents a comprehensive approach to sentiment analysis of nuclear-related social media posts using large language models. An automated web scraping solution was implemented, which extracted 120,000+ posts on Instagram Threads-originating from the United States-from 83 nuclear-related keywords using Playwright, a Python automation library. An interactive data dashboard to display real- time sentiment statistics was developed by integrating an automated data pipeline that dynamically updates the displayed statistics based on newly collected social media interactions. Overall, the study found that most online sentiment toward nuclear power is negative.",
    tech: [
      "Python"
    ],
    img: "socialmedia",
    w: 1400,
    h: 756,
    link: null,
    github: "https://github.com/aims-umich/aims-dashboard",
    featured: true
  },
  {
    title: "Real vs. Fake Face Detector",
    category: "AI / Machine Learning",
    summary: "",
    body: "Built and trained an EfficientNet-B5-based CNN model on a dataset of 140,000 face images, achieving a 97% validation accuracy in detecting photoshopped images. Enhanced model performance and accuracy through meticulous data preprocessing and augmentation techniques, including color jitter and random horizontal/vertical flips, resulting in a 14% improvement in validation accuracy. Utilized the Grad-CAM visualization technique to identify key facial features used by the model, then using that data to continuously optimize performance by fine-tuning the model's hyperparameters.",
    tech: [
      "Python",
      "PyTorch",
      "EfficientNet-B5"
    ],
    img: "rvf",
    w: 498,
    h: 280,
    link: "https://docs.google.com/presentation/d/1dPoYFZlxFjBm6SLyaRf9dglWmkp154A-kizWcP0N7Hk/edit?usp=sharing",
    github: null,
    featured: false
  },
  {
    title: "Multilayer Perceptron (MLP)",
    category: "AI / Machine Learning",
    summary: "",
    body: "Developed a Multilayer Perceptron from scratch. Optimized training efficiency with advanced algorithms for back-propagation and gradient descent, significantly reducing computational time and resource usage.",
    tech: [
      "Python"
    ],
    img: "mlp",
    w: 760,
    h: 672,
    link: null,
    github: null,
    featured: false
  },
  {
    title: "Piazza Topic Classifier",
    category: "AI / Machine Learning",
    summary: "",
    body: "Automatically classifying posts from the EECS 280 Piazza forum using natural language processing and machine learning techniques. Essential data structures such as binary search trees and maps were implemented, alongside the application of recursion, function objects, templates, and custom comparators. The solution efficiently identifies the subject of posts by analyzing their content and utilizing a bag-of-words model within a supervised learning framework.",
    tech: [
      "C++"
    ],
    img: "piazza",
    w: 200,
    h: 200,
    link: null,
    github: null,
    featured: false
  },
  {
    title: "Sharded KV Store with Paxos",
    category: "Computer Science",
    summary: "",
    body: "A fault-tolerant distributed key-value storage system that horizontally scales via sharding and achieves strong consistency using Paxos-based replication. The architecture consists of a centralized shard master (also replicated with Paxos) that dynamically assigns shards to replica groups, and multiple shardkv groups that serve client requests while maintaining linearizable semantics. The system supports reconfiguration through Join, Leave, and Move operations, carefully coordinating shard transfers between replica groups without violating consistency. Each replica group logs both client operations and shard movements through Paxos to ensure a globally consistent order of execution, even during concurrent updates and rebalancing. The implementation handles duplicate request detection, inter-group shard migration, and strict single-copy semantics, mirroring core ideas from large-scale systems like Bigtable and Spanner.",
    tech: [
      "Go",
      "Paxos",
      "RPC",
      "Concurrency",
      "Fault Tolerance",
      "Sharding"
    ],
    img: "shardkv",
    w: 1400,
    h: 583,
    link: null,
    github: null,
    featured: false
  },
  {
    title: "Paxos-based Key/Value Service",
    category: "Computer Science",
    summary: "",
    body: "A fault-tolerant distributed key/value storage system built on top of a custom implementation of the Paxos consensus algorithm. The system eliminates the need for a centralized coordinator by allowing any replica to accept client requests while ensuring all operations are executed in a globally consistent order. A layered architecture separates concerns between the Paxos protocol, a replicated state machine (RSM) log, and the application-level key/value store. Each client request (Get, Put, Append) is recorded as an operation in a replicated log, guaranteeing linearizable consistency and at-most-once semantics even under unreliable networks, message loss, and partial failures. The system supports concurrent consensus across multiple log instances, efficient memory reclamation through instance forgetting, and robust duplicate request detection to handle client retries across replicas.",
    tech: [
      "Go",
      "Paxos",
      "Concurrency",
      "RPC",
      "Fault Tolerance"
    ],
    img: "paxos",
    w: 857,
    h: 410,
    link: null,
    github: null,
    featured: false
  },
  {
    title: "Primary/Backup Key-Value Service",
    category: "Computer Science",
    summary: "",
    body: "Designed and implemented a fault-tolerant distributed key-value storage system using primary/backup replication coordinated by a centralized view service. Built a dynamic view management protocol that continuously tracks server liveness via heartbeat (Ping) RPCs and safely promotes backups to primary while preventing split-brain scenarios through strict acknowledgment rules. Engineered a replication pipeline where the primary forwards all client operations (Put, Append, Get) to the backup to maintain strong consistency and linearizability, ensuring exactly-once semantics despite client retries and network failures. Developed mechanisms for state transfer, allowing newly joined or recovering backup servers to receive a full snapshot of the key-value database along with deduplication metadata. Carefully handled edge cases such as server crashes, restarts, and network partitions, ensuring that at most one primary is active at any time and that stale replicas are invalidated upon rejoining the system. Leveraged Go concurrency primitives and RPC-based communication to coordinate multiple servers under failure-prone conditions while maintaining correctness and availability.",
    tech: [
      "Go",
      "RPC",
      "Fault Tolerance",
      "Replication",
      "Concurrency",
      "Client-Server Architecture"
    ],
    img: "primary-backup",
    w: 1038,
    h: 462,
    link: null,
    github: null,
    featured: false
  },
  {
    title: "MapReduce Framework",
    category: "Computer Science",
    summary: "",
    body: "Built a fault-tolerant MapReduce framework from scratch in Python, enabling distributed execution of large-scale data processing jobs across multiple worker nodes. Designed a Manager-Worker architecture with custom TCP/UDP socket communication for job scheduling, worker coordination, and heartbeat-based failure detection. Implemented streaming map and reduce pipelines using subprocesses to ensure O(1) memory usage, along with hash-based partitioning and external sorting for scalable data shuffling. Engineered automatic task reassignment for failed workers and a concurrent scheduling system that maximizes parallelism while maintaining correctness across non-deterministic execution.",
    tech: [
      "Python",
      "Sockets (TCP/UDP)",
      "Multithreading",
      "Unix"
    ],
    img: "mapreduce",
    w: 1400,
    h: 611,
    link: null,
    github: null,
    featured: false
  },
  {
    title: "LC-2K Cache Simulator",
    category: "Computer Science",
    summary: "",
    body: "Implemented a cycle-integrated LC-2K cache simulator supporting configurable block size, associativity, and set count. Modeled unified instruction/data cache with write-back and write-allocate policies and LRU replacement. Handled instruction fetch, load, and store requests through a cache_access interface with correct miss handling, block transfers between memory and cache, and dirty eviction logic. Logged all cache-to-processor and memory transfer actions while maintaining accurate cache state and statistics.",
    tech: [
      "C",
      "Computer Architecture",
      "LRU"
    ],
    img: "cache",
    w: 1400,
    h: 861,
    link: null,
    github: null,
    featured: false
  },
  {
    title: "LC-2K Pipeline Simulator",
    category: "Computer Science",
    summary: "",
    body: "Built a cycle-accurate LC-2K pipeline simulator modeling IF, ID, EX, MEM, and WB stages with full pipeline register state tracking. Implemented data forwarding and load-use stalling to resolve hazards, along with branch prediction and squash logic for control hazards. Ensured correct halt behavior at MEM/WB stage and simulated non-forwarding register file timing. Focused on accurate cycle-by-cycle execution of overlapping instructions.",
    tech: [
      "C",
      "Computer Architecture"
    ],
    img: "pipeline",
    w: 1400,
    h: 651,
    link: null,
    github: null,
    featured: false
  },
  {
    title: "Advanced Assembler and Linker",
    category: "Computer Science",
    summary: "",
    body: "Built an LC-2K assembler and linker for multi-file programs, handling label resolution, symbol/relocation tables, and executable generation. Also implemented a recursive assembly function using stack frames and JALR to compute combination(n,r), demonstrating low-level control flow, memory management, and function calls.",
    tech: [
      "C",
      "Assembly"
    ],
    img: "linker",
    w: 1400,
    h: 706,
    link: null,
    github: null,
    featured: false
  },
  {
    title: "Assembler, Simulator, and Assembly-Language Multiplication",
    category: "Computer Science",
    summary: "",
    body: "Built a full LC-2K toolchain including an assembler, simulator, and assembly multiplication program. The assembler translates LC-2K assembly into machine code using a two-pass label resolution and encoding process with strict error checking. The simulator executes LC-2K machine code by decoding instructions, managing registers and memory, and simulating control flow until halt. The assembly program performs efficient shift-and-add multiplication of two 15-bit integers under tight cycle and size constraints.",
    tech: [
      "C",
      "Assembly"
    ],
    img: "lc2k",
    w: 864,
    h: 434,
    link: null,
    github: null,
    featured: false
  },
  {
    title: "Pokemon",
    category: "Computer Science",
    summary: "",
    body: "Implemented algorithms to solve the Traveling Salesman Problem (TSP) in a graph represented by x-y coordinates, utilizing a branch and bound method for optimal solutions and exploring the farthest insertion heuristic for near-optimal results. Calculated optimal paths and connections between vertices, ensuring minimal total edge weight by leveraging appropriate data structures and Prim's Algorithm. These methods collectively addressed the challenge of efficiently finding both exact and approximate solutions to TSP within given performance constraints.",
    tech: [
      "C++"
    ],
    img: "pokemon",
    w: 600,
    h: 415,
    link: null,
    github: null,
    featured: false
  },
  {
    title: "281Bank",
    category: "Computer Science",
    summary: "",
    body: "Designed and implemented a real-time bank wire transfer simulator for 281Bank, leveraging multiple data structures for efficient processing of accounts, transactions, and queries. The simulator supports various operations such as user login/logout, balance checks, and placing transactions, while ensuring fraud detection and real-time gross settlements. It handles complex transaction scenarios with transaction fees, loyalty discounts, and unique query functionalities. Emphasized the selection of appropriate data structures, runtime and storage optimization, and real-time transaction integrity, with the ability to process operations efficiently even under high load while ensuring accurate and secure transaction records.",
    tech: [
      "C++"
    ],
    img: "bank",
    w: 1400,
    h: 933,
    link: null,
    github: null,
    featured: false
  },
  {
    title: "Stock Simulator",
    category: "Computer Science",
    summary: "",
    body: "Designed and implemented a real-time stock market simulator using priority queues and deques for efficient data handling and market trend analysis. Acquired skills in stream-based algorithms and running median calculations, enabling the identification of optimal trading strategies in different market conditions.",
    tech: [
      "C++"
    ],
    img: "stock",
    w: 1080,
    h: 675,
    link: null,
    github: null,
    featured: false
  },
  {
    title: "Back To The Ship",
    category: "Computer Science",
    summary: "",
    body: "Created a maze-solver to navigate a 3D maze on a space station using breadth-first search (BFS) and depth-first search (DFS) algorithms with a focus on map and coordinate list mode input/output. Implemented BFS and DFS using a search container, handling command-line arguments with getopt_long(), and validating input. The maze included walls, floors, starting and ending points, and elevators that connect different levels. Generated the appropriate path from the starting location to the spacecraft hangar by marking the route taken in the specified format. Emphasized efficient algorithm implementation, error checking, and good coding practices.",
    tech: [
      "C++",
      "Depth First Search (DFS)",
      "Breadth First Search (BFS)"
    ],
    img: "maze",
    w: 700,
    h: 392,
    link: null,
    github: null,
    featured: false
  },
  {
    title: "Emacs Clone",
    category: "Computer Science",
    summary: "",
    body: "Developed a terminal-based text editor utilizing doubly-linked lists for efficient text manipulation. Implemented dynamic memory management and iterator functionality to support features like cursor movement, text insertion, and deletion. Built and test a TextBuffer class, ensuring robust performance through unit testing and interactive debugging, ultimately creating a functional, efficient text editor from scratch.",
    tech: [
      "C++"
    ],
    img: "emacs",
    w: 612,
    h: 563,
    link: null,
    github: null,
    featured: false
  },
  {
    title: "Euchre Simulator",
    category: "Computer Science",
    summary: "",
    body: "Recreated the popular game Euchre on C++.",
    tech: [
      "C++",
      "OOP"
    ],
    img: "euchre",
    w: 1400,
    h: 730,
    link: null,
    github: null,
    featured: false
  }
];

export const ROLES: Role[] = [
  {
    dates: "Dec 2026-Now",
    org: "Los Alamos National Laboratory",
    logo: "lanl",
    role: "Research Engineer",
    team: "Monte Carlo Neutronics, Agents",
    place: "Los Alamos, NM",
    current: true,
    note: null
  },
  {
    dates: "Aug 2026-Now",
    org: "University of Michigan CSE",
    logo: "michigan",
    role: "Instructional Aide",
    team: "EECS 491: Distributed Systems",
    place: "Ann Arbor, MI",
    current: true,
    note: "One of 8 instructional aides for 240+ students: weekly office hours, plus exam and homework questions that reinforce key concepts. Leads weekly discussions for 40+ students on concurrency, distributed scaling, replication and consensus (Primary/Backup, Paxos) and consistency models (Linearizability, CAP/PACELC)."
  },
  {
    dates: "Aug 2026-Now",
    org: "Michigan Blockchain",
    logo: "mb",
    role: "Head of Research",
    team: "Investment Researcher, Jan 2025-Aug 2026",
    place: "Ann Arbor, MI",
    current: true,
    note: "Head of Research since August 2026; Investment Researcher from January 2025. $50M+ AUM. Ranked #1 of 19 schools for the 2025 academic year with 60%+ returns."
  },
  {
    dates: "Sep 2024-Now",
    org: "AIMS Lab",
    logo: "aims",
    role: "AI/ML Research Assistant",
    team: "University of Michigan",
    place: "Ann Arbor, MI",
    current: true,
    note: "Co-authored NuclearDiffusion: Text-to-Image Foundation Models for Learning Nuclear Energy Concepts, a domain-specific fine-tuning pathway for open-source diffusion models. Engineered a multi-modal extraction pipeline (CLIP embeddings, tiered LLM validation) that processed 262,000+ unstructured assets with 97%+ noise reduction at under $0.001 per artifact."
  },
  {
    dates: "May-Aug 2026",
    org: "Coinbase",
    logo: "coinbase",
    role: "Software Engineer Intern",
    team: "Platform Infrastructure",
    place: "San Francisco, CA",
    current: false,
    note: "Architected a new OCI-based deployment infrastructure, expanding deploy coverage to ~99% across Kubernetes workloads, S3 static assets, AWS SAM applications, Bedrock AgentCore resources and Auto Scaling Groups. Content-addressed OCI layer deduplication skips 70%+ of registry bytes and makes end-to-end deploys 25x faster over gRPC."
  },
  {
    dates: "May-Aug 2025",
    org: "Amazon Web Services",
    logo: "amazon",
    role: "Software Development Engineer Intern",
    team: "AWS Glue Systems Development",
    place: "New York, NY",
    current: false,
    note: "Invented an automated mechanism to securely forward 5B+ Glue log streams across accounts from 80+ connectors, and built a platform for centralized data visualization and query management on Athena and DynamoDB. Scaled it to 35+ regions with a CDK pipeline for full Region Launch Automation."
  }
];

export const EDUCATION: Education = {
  school: "University of Michigan",
  logo: "michigan",
  degree: "B.S.E. in Computer Science",
  minors: "Double minor in Mathematics and Business (Ross School of Business)",
  courses: [
    {
      code: "EECS 491",
      title: "Distributed Systems",
      status: ""
    },
    {
      code: "EECS 485",
      title: "Web Systems",
      status: ""
    },
    {
      code: "EECS 482",
      title: "Operating Systems",
      status: "Scheduled"
    },
    {
      code: "EECS 449",
      title: "Conversational Artificial Intelligence",
      status: "Scheduled"
    },
    {
      code: "EECS 445",
      title: "Introduction to Machine Learning",
      status: ""
    },
    {
      code: "EECS 398",
      title: "Practical Data Science",
      status: ""
    },
    {
      code: "EECS 376",
      title: "Foundations of Computer Science",
      status: ""
    },
    {
      code: "EECS 370",
      title: "Computer Organization",
      status: ""
    },
    {
      code: "EECS 281",
      title: "Data Structures and Algorithms",
      status: ""
    },
    {
      code: "EECS 280",
      title: "Programming (OOP) & Intro Data Structures",
      status: ""
    },
    {
      code: "EECS 203",
      title: "Discrete Mathematics",
      status: ""
    },
    {
      code: "MATH 425",
      title: "Introduction to Probability",
      status: ""
    },
    {
      code: "MATH 217",
      title: "Linear Algebra",
      status: ""
    },
    {
      code: "MATH",
      title: "Calculus 1, 2, 3",
      status: ""
    },
    {
      code: "STATS 413",
      title: "Applied Regression Analysis",
      status: ""
    }
  ],
  awards: [
    {
      title: "James B. Angell Scholar",
      desc: "Achieve an 'A' record for 2+ consecutive terms"
    },
    {
      title: "William J. Branstrom Freshman Prize",
      desc: "Top 5% of Class"
    },
    {
      title: "Dean's Honor List",
      desc: "Awarded 2x"
    },
    {
      title: "University Honors",
      desc: "Academic Excellence"
    }
  ],
  activities: [
    {
      name: "Y Combinator Startup School",
      logo: "yc",
      role: ""
    },
    {
      name: "Tau Beta Pi",
      logo: "tbp",
      role: "Distinguished Active"
    },
    {
      name: "Michigan Blockchain",
      logo: "mb",
      role: "Head of Research"
    },
    {
      name: "Korean-American Scientists and Engineers Association",
      short: "KSEA",
      logo: "ksea",
      role: "Engineering Committee"
    },
    {
      name: "Michigan Data Science Team",
      short: "MDST",
      logo: "mdst",
      role: ""
    },
    {
      name: "Michigan Student Artificial Intelligence Lab",
      short: "MSAIL",
      logo: "msail",
      role: ""
    }
  ]
};

export const SKILLS: SkillGroup[] = [
  {
    group: "Languages",
    items: [
      {
        name: "C",
        icon: "c",
        at: 0
      },
      {
        name: "C++",
        icon: "cpp",
        at: 1
      },
      {
        name: "Python",
        icon: "python",
        at: 2
      },
      {
        name: "Go",
        icon: "go",
        at: 3
      },
      {
        name: "TypeScript",
        icon: "typescript",
        at: 4
      },
      {
        name: "JavaScript",
        icon: "javascript",
        at: 5
      },
      {
        name: "SQL",
        icon: "sql",
        at: 6
      },
      {
        name: "HTML5",
        icon: "html5",
        at: 7
      },
      {
        name: "CSS3",
        icon: "css3",
        at: 8
      },
      {
        name: "HCL",
        icon: "hcl",
        at: 9
      },
      {
        name: "LaTeX",
        icon: "latex",
        at: 10
      }
    ]
  },
  {
    group: "Backend",
    items: [
      {
        name: "Node.js",
        icon: "nodejs",
        at: 11
      },
      {
        name: "Express.js",
        icon: "expressjs",
        at: 12
      },
      {
        name: "Flask",
        icon: "flask",
        at: 13
      },
      {
        name: "FastAPI",
        icon: "fastapi",
        at: 14
      },
      {
        name: "PostgreSQL",
        icon: "postgresql",
        at: 15
      },
      {
        name: "Supabase",
        icon: "supabase",
        at: 16
      },
      {
        name: "AWS Athena",
        icon: "aws-athena",
        at: 17
      },
      {
        name: "AWS DynamoDB",
        icon: "aws-dynamodb",
        at: 18
      }
    ]
  },
  {
    group: "Data Science",
    items: [
      {
        name: "Pandas",
        icon: "pandas",
        at: 19
      },
      {
        name: "NumPy",
        icon: "numpy",
        at: 20
      },
      {
        name: "Plotly",
        icon: "plotly",
        at: 21
      },
      {
        name: "Scikit-Learn",
        icon: "scikit-learn",
        at: 22
      },
      {
        name: "AWS Glue",
        icon: "aws-glue",
        at: 23
      }
    ]
  },
  {
    group: "AI/ML",
    items: [
      {
        name: "PyTorch",
        icon: "pytorch",
        at: 24
      },
      {
        name: "TensorFlow",
        icon: "tensorflow",
        at: 25
      },
      {
        name: "OpenCV",
        icon: "opencv",
        at: 26
      }
    ]
  },
  {
    group: "Frontend",
    items: [
      {
        name: "React",
        icon: "react",
        at: 27
      },
      {
        name: "Next.js",
        icon: "nextjs",
        at: 28
      },
      {
        name: "TailwindCSS",
        icon: "tailwindcss",
        at: 29
      },
      {
        name: "MaterialUI",
        icon: "materialui",
        at: 30
      },
      {
        name: "AceternityUI",
        icon: "aceternityui",
        at: 31
      },
      {
        name: "Framer Motion",
        icon: "framer-motion",
        at: 32
      }
    ]
  },
  {
    group: "Infrastructure",
    items: [
      {
        name: "Docker",
        icon: "docker",
        at: 33
      },
      {
        name: "Kubernetes",
        icon: "kubernetes",
        at: 34
      },
      {
        name: "Terraform",
        icon: "terraform",
        at: 35
      },
      {
        name: "OCI",
        icon: "oci",
        at: 36
      }
    ]
  },
  {
    group: "Cloud Architecture",
    items: [
      {
        name: "AWS EC2",
        icon: "aws-ec2",
        at: 37
      },
      {
        name: "AWS ELB",
        icon: "aws-elb",
        at: 38
      },
      {
        name: "AWS ECS",
        icon: "aws-ecs",
        at: 39
      },
      {
        name: "AWS Fargate",
        icon: "aws-fargate",
        at: 40
      },
      {
        name: "AWS Route53",
        icon: "aws-route53",
        at: 41
      },
      {
        name: "AWS Certificate Manager",
        icon: "aws-certificate-manager",
        at: 42
      }
    ]
  },
  {
    group: "Developer Tools",
    items: [
      {
        name: "Git",
        icon: "git",
        at: 43
      },
      {
        name: "GitHub",
        icon: "github",
        at: 44
      },
      {
        name: "VSCode",
        icon: "vscode",
        at: 45
      },
      {
        name: "Bash",
        icon: "bash",
        at: 46
      },
      {
        name: "Jupyter",
        icon: "jupyter",
        at: 47
      },
      {
        name: "Postman",
        icon: "postman",
        at: 48
      },
      {
        name: "Valgrind",
        icon: "valgrind",
        at: 54
      },
      {
        name: "Vercel",
        icon: "vercel",
        at: 49
      },
      {
        name: "Claude Code",
        icon: "claude-code",
        at: 50
      },
      {
        name: "AWS CDK",
        icon: "aws-cdk",
        at: 51
      },
      {
        name: "AWS CloudWatch",
        icon: "aws-cloudwatch",
        at: 52
      },
      {
        name: "AWS IAM",
        icon: "aws-iam",
        at: 53
      }
    ]
  }
];
