// The bundled copy of the site's content: one document in the shape of lib/content/schema.ts.
// The site renders it when no database is configured, and when the database cannot be read or holds no valid
// revision (lib/content/index.ts). It is also the seed for the database: `npm run db:setup` stores it as the
// first revision of an empty one.
// `npm run check` (run by `npm run build`) validates it against the schema, so a mistake here fails the build
// rather than a page. Image addresses are full paths (or https URLs), never bare file names.
import type { Content } from '@/lib/content/schema';

export const BUNDLED_CONTENT: Content = {
  site: {
    name: "Jeremy Moon",
    description: "Jeremy Moon. Senior at the University of Michigan, B.S.E. Computer Science.",
    url: "https://www.jeremymoon.dev",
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
      },
      {
        name: "X",
        handle: "x.com/_jeremymoon",
        url: "https://x.com/_jeremymoon"
      },
      {
        name: "Google Scholar",
        handle: "scholar.google.com",
        url: "https://scholar.google.com/citations?user=crhO4LcAAAAJ&hl=en"
      }
    ]
  },
  home: {
    portrait: {
      src: "/space/v1/img/portrait_circle.webp",
      w: 589,
      h: 640
    },
    bio: "Hi there! I'm a senior at the University of Michigan studying CS, Math, and Business. I work on infra, distributed systems, and agentic systems, previously at Coinbase and AWS. I'm also passionate about blockchain technology, both researching protocols and trading onchain. Outside of work, you'll find me training Muay Thai/boxing. Go Blue!",
    photos: [
      {
        src: "/space/v1/img/photos/photo1.webp",
        thumb: "/space/v1/img/photos/thumb1.webp",
        tall: false
      },
      {
        src: "/space/v1/img/photos/photo2.webp",
        thumb: "/space/v1/img/photos/thumb2.webp",
        tall: true
      },
      {
        src: "/space/v1/img/photos/photo3.webp",
        thumb: "/space/v1/img/photos/thumb3.webp",
        tall: false
      },
      {
        src: "/space/v1/img/photos/photo4.webp",
        thumb: "/space/v1/img/photos/thumb4.webp",
        tall: false
      },
      {
        src: "/space/v1/img/photos/photo5.webp",
        thumb: "/space/v1/img/photos/thumb5.webp",
        tall: true
      },
      {
        src: "/space/v1/img/photos/photo6.webp",
        thumb: "/space/v1/img/photos/thumb6.webp",
        tall: false
      },
      {
        src: "/space/v1/img/photos/photo7.webp",
        thumb: "/space/v1/img/photos/thumb7.webp",
        tall: false
      },
      {
        src: "/space/v1/img/photos/photo8.webp",
        thumb: "/space/v1/img/photos/thumb8.webp",
        tall: false
      },
      {
        src: "/space/v1/img/photos/photo9.webp",
        thumb: "/space/v1/img/photos/thumb9.webp",
        tall: false
      },
      {
        src: "/space/v1/img/photos/photo10.webp",
        thumb: "/space/v1/img/photos/thumb10.webp",
        tall: false
      }
    ],
    selectedWork: [
      {
        title: "AIMS Lab Showcase Website",
        summary: "The official site of the AIMS lab.",
        stack: [
          "Next.js",
          "Tailwind",
          "TypeScript"
        ],
        image: {
          src: "/space/v1/img/project-aims-thumb.webp",
          w: 520,
          h: 281
        },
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
        image: {
          src: "/space/v1/img/project-sentiment-thumb.webp",
          w: 520,
          h: 280
        },
        link: null,
        linkLabel: null
      }
    ]
  },
  facts: {
    place: "Ann Arbor, MI",
    timeZone: "America/Detroit",
    wakatime: "https://wakatime.com/@jere67"
  },
  about: {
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
          art: "/space/v1/img/music/paperthin.webp"
        },
        {
          title: "Alive (feat RUNN) [Trivecta Remix]",
          artist: "Dabin, RUNN, Trivecta",
          art: "/space/v1/img/music/alive.webp"
        },
        {
          title: "Waiting for Love",
          artist: "Avicii",
          art: "/space/v1/img/music/wfl.webp"
        },
        {
          title: "Retraced",
          artist: "NURKO, HALIENE",
          art: "/space/v1/img/music/retraced.webp"
        },
        {
          title: "hold my hand",
          artist: "Knock2, Sophia Gripari",
          art: "/space/v1/img/music/holdmyhand.webp"
        }
      ],
      artists: [
        {
          title: null,
          artist: "Avicii",
          art: "/space/v1/img/music/avicii.webp"
        },
        {
          title: null,
          artist: "ILLENIUM",
          art: "/space/v1/img/music/illenium.webp"
        },
        {
          title: null,
          artist: "Dabin",
          art: "/space/v1/img/music/dabin.webp"
        },
        {
          title: null,
          artist: "Seven Lions",
          art: "/space/v1/img/music/sevenlions.webp"
        },
        {
          title: null,
          artist: "Knock2",
          art: "/space/v1/img/music/knock2.webp"
        }
      ]
    }
  },
  projects: {
    categories: [
      {
        name: "Web Applications",
        items: [
          {
            title: "AIMS Website",
            summary: "The official website for the Artificial Intelligence and Multiphysics Simulations (AIMS) lab.",
            body: "The official website for the Artificial Intelligence and Multiphysics Simulations (AIMS) lab.",
            tech: [
              "Next.js",
              "Tailwind CSS",
              "TypeScript"
            ],
            image: {
              thumb: "/space/v1/img/projects/aims-website.webp",
              large: "/space/v1/img/projects/aims-website-lg.webp",
              w: 1400,
              h: 758
            },
            link: "https://aims-umich.com",
            github: "https://github.com/jere67/aims-website"
          },
          {
            title: "SpeechMaps",
            summary: "An AI-powered voice interface for crash detection and optimized route rerouting.",
            body: "SpeechMaps is an innovative navigation solution that optimizes your travel routes by dynamically reconfiguring them with AI based on real-time traffic incidents. Unlike conventional GPS applications that may not promptly update route conditions, SpeechMaps allows users to report accidents directly through voice input, ensuring immediate updates to avoid congested or blocked areas and uploading the incident for all users to see who are connected to the SpeechMaps network.",
            tech: [
              "Groq AI",
              "Next.js",
              "Tailwind CSS",
              "TypeScript"
            ],
            image: {
              thumb: "/space/v1/img/projects/speechmaps.webp",
              large: "/space/v1/img/projects/speechmaps-lg.webp",
              w: 1400,
              h: 759
            },
            link: "https://speechmaps.vercel.app/",
            github: "https://github.com/jere67/speechmaps"
          },
          {
            title: "Gym.ai",
            summary: "",
            body: "Using Google's novel Gemini 1.5 Pro technology, Gym.ai revolutionizes the way you train. With cutting-edge AI analysis, Gym.ai allows individuals to upload their own lifting videos and get personalized feedback on your exercise form. It can help you optimize your workouts, prevent injuries, and reach your fitness goals faster.",
            tech: [
              "Gemini 1.5 Pro API",
              "React",
              "Tailwind CSS",
              "Flask"
            ],
            image: {
              thumb: "/space/v1/img/projects/gymai.webp",
              large: "/space/v1/img/projects/gymai-lg.webp",
              w: 1400,
              h: 757
            },
            link: "https://pitch.com/v/googlexmhacks-xtff53",
            github: null
          },
          {
            title: "Crypto Moon",
            summary: "",
            body: "Crypto Moon is a website that allows users to track the top 10 cryptocurrencies by market capitalization. It provides accurate, real-time data on coin prices, market caps, 24-hour price changes, and trading volume. The app was built with Express.js for the backend, Axios for making API requests to Coingecko API, and EJS for templating. Please note the link takes a while to load.",
            tech: [
              "EJS",
              "Node.js",
              "Express.js",
              "CoinGecko API"
            ],
            image: {
              thumb: "/space/v1/img/projects/crypto-moon.webp",
              large: "/space/v1/img/projects/crypto-moon-lg.webp",
              w: 1400,
              h: 759
            },
            link: "https://crypto-moon-uetp.onrender.com/",
            github: "https://github.com/jere67/crypto-moon"
          },
          {
            title: "Personal Website",
            summary: "",
            body: "Thank you for taking the time to visit my website and learn more about my education, projects, and skills!",
            tech: [
              "Next.js",
              "Tailwind CSS",
              "TypeScript",
              "Three.js",
              "Aceternity UI"
            ],
            image: {
              thumb: "/space/v1/img/projects/personal-website.webp",
              large: "/space/v1/img/projects/personal-website-lg.webp",
              w: 1400,
              h: 758
            },
            link: null,
            github: "https://github.com/jere67/personal-website"
          },
          {
            title: "Blog Moon",
            summary: "",
            body: "Personal Blog Website. Features post creation, read, update, and delete. Styled with Bootstrap 5. Well-styled and responsive, ensuring a good user experience on both desktop and mobile devices. Created using EJS, Node.js, and Express.js. Developed my own blog API using REST and Axios. Please note the link takes a while to load.",
            tech: [
              "EJS",
              "Node.js",
              "Express.js",
              "REST API"
            ],
            image: {
              thumb: "/space/v1/img/projects/blog.webp",
              large: "/space/v1/img/projects/blog-lg.webp",
              w: 1400,
              h: 757
            },
            link: "https://blogmoon-f26g.onrender.com/",
            github: "https://github.com/jere67/blog"
          },
          {
            title: "Sushi Restaurant",
            summary: "",
            body: "A website to promote a sushi restaurant using HTML and CSS. Modern, fully responsive HTML & CSS website with animations. My first front-end project.",
            tech: [
              "HTML5",
              "CSS3",
              "JavaScript"
            ],
            image: {
              thumb: "/space/v1/img/projects/sushiman.webp",
              large: "/space/v1/img/projects/sushiman-lg.webp",
              w: 1400,
              h: 760
            },
            link: "https://sushimanwebsite.netlify.app/",
            github: "https://github.com/jere67/sushiman"
          },
          {
            title: "Keeper App",
            summary: "",
            body: "A web app like Google Jamboard. Features note creation, read, update, and delete. Created using React and Material-UI. My first React project.",
            tech: [
              "React",
              "Material UI"
            ],
            image: {
              thumb: "/space/v1/img/projects/keeper.webp",
              large: "/space/v1/img/projects/keeper-lg.webp",
              w: 1400,
              h: 757
            },
            link: null,
            github: "https://github.com/jere67/blog"
          },
          {
            title: "Ask485",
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
            image: {
              thumb: "/space/v1/img/projects/ask485.webp",
              large: "/space/v1/img/projects/ask485-lg.webp",
              w: 1400,
              h: 1137
            },
            link: null,
            github: null
          },
          {
            title: "Insta485",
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
            image: {
              thumb: "/space/v1/img/projects/insta485.webp",
              large: "/space/v1/img/projects/insta485-lg.webp",
              w: 481,
              h: 540
            },
            link: null,
            github: null
          }
        ]
      },
      {
        name: "Data Science",
        items: [
          {
            title: "Who is the ATP Superstar?",
            summary: "Data analysis and HistGradientBoostingClassifier model to predict ATP tour match outcomes with 92.01% accuracy.",
            body: "The Association of Tennis Professionals (ATP) is the main governing body for men's professional tennis and the ATP tour is a worldwide tour with a series of tournaments consisting of the best tennis players around the globe. In our dataset, we have 74906 matches spanning across 2000-2024. Ultimately, the question we plan to investigate further in this project is: How strongly do pre-match player statistics, such as rank, age, height, and seeding predict the match winner? This question delves into the core predictability of tennis matches based on readily available player information before the match starts. Also, it explores fundamental factors often discussed by commentators and analysts.",
            tech: [
              "Python",
              "Pandas",
              "Numpy",
              "Plotly",
              "Scikit-learn"
            ],
            image: {
              thumb: "/space/v1/img/projects/roger-federer.webp",
              large: "/space/v1/img/projects/roger-federer-lg.webp",
              w: 800,
              h: 500
            },
            link: "https://pvarshh.github.io/tennis-prediction/",
            github: "https://github.com/pvarshh/tennis-predictor"
          },
          {
            title: "College Football Data Analysis and Predictive Model",
            summary: "",
            body: "Leveraged Pandas and NumPy to extract and clean data, ensuring consistency and handling outliers. Performed Exploratory Data Analysis (EDA) using Matplotlib to uncover hidden trends and patterns within the dataset, resulting in a 12% increase in model accuracy by identifying critical metrics and optimizing input parameters. Developed a neural network using PyTorch to predict a team's likelihood of success, achieving an 88% testing accuracy and perfectly predicting the top 3 teams in the AP CFB rankings.",
            tech: [
              "Python",
              "Pandas",
              "Numpy",
              "Matplotlib",
              "PyTorch"
            ],
            image: {
              thumb: "/space/v1/img/projects/cfb.webp",
              large: "/space/v1/img/projects/cfb-lg.webp",
              w: 1400,
              h: 620
            },
            link: "https://docs.google.com/presentation/d/1JG1YpatsfPBC2xulceMwgYus-XceAORbxci4aufUXpU/edit#slide=id.p",
            github: null
          }
        ]
      },
      {
        name: "AI / Machine Learning",
        items: [
          {
            title: "Social Media Sentiment Analysis",
            summary: "Real time sentiment analysis for clean energy transition with large language models.",
            body: "This project presents a comprehensive approach to sentiment analysis of nuclear-related social media posts using large language models. An automated web scraping solution was implemented, which extracted 120,000+ posts on Instagram Threads-originating from the United States-from 83 nuclear-related keywords using Playwright, a Python automation library. An interactive data dashboard to display real- time sentiment statistics was developed by integrating an automated data pipeline that dynamically updates the displayed statistics based on newly collected social media interactions. Overall, the study found that most online sentiment toward nuclear power is negative.",
            tech: [
              "Python"
            ],
            image: {
              thumb: "/space/v1/img/projects/socialmedia.webp",
              large: "/space/v1/img/projects/socialmedia-lg.webp",
              w: 1400,
              h: 756
            },
            link: null,
            github: "https://github.com/aims-umich/aims-dashboard"
          },
          {
            title: "Real vs. Fake Face Detector",
            summary: "",
            body: "Built and trained an EfficientNet-B5-based CNN model on a dataset of 140,000 face images, achieving a 97% validation accuracy in detecting photoshopped images. Enhanced model performance and accuracy through meticulous data preprocessing and augmentation techniques, including color jitter and random horizontal/vertical flips, resulting in a 14% improvement in validation accuracy. Utilized the Grad-CAM visualization technique to identify key facial features used by the model, then using that data to continuously optimize performance by fine-tuning the model's hyperparameters.",
            tech: [
              "Python",
              "PyTorch",
              "EfficientNet-B5"
            ],
            image: {
              thumb: "/space/v1/img/projects/rvf.webp",
              large: "/space/v1/img/projects/rvf-lg.webp",
              w: 498,
              h: 280
            },
            link: "https://docs.google.com/presentation/d/1dPoYFZlxFjBm6SLyaRf9dglWmkp154A-kizWcP0N7Hk/edit?usp=sharing",
            github: null
          },
          {
            title: "Multilayer Perceptron (MLP)",
            summary: "",
            body: "Developed a Multilayer Perceptron from scratch. Optimized training efficiency with advanced algorithms for back-propagation and gradient descent, significantly reducing computational time and resource usage.",
            tech: [
              "Python"
            ],
            image: {
              thumb: "/space/v1/img/projects/mlp.webp",
              large: "/space/v1/img/projects/mlp-lg.webp",
              w: 760,
              h: 672
            },
            link: null,
            github: null
          },
          {
            title: "Piazza Topic Classifier",
            summary: "",
            body: "Automatically classifying posts from the EECS 280 Piazza forum using natural language processing and machine learning techniques. Essential data structures such as binary search trees and maps were implemented, alongside the application of recursion, function objects, templates, and custom comparators. The solution efficiently identifies the subject of posts by analyzing their content and utilizing a bag-of-words model within a supervised learning framework.",
            tech: [
              "C++"
            ],
            image: {
              thumb: "/space/v1/img/projects/piazza.webp",
              large: "/space/v1/img/projects/piazza-lg.webp",
              w: 200,
              h: 200
            },
            link: null,
            github: null
          }
        ]
      },
      {
        name: "Computer Science",
        items: [
          {
            title: "Sharded KV Store with Paxos",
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
            image: {
              thumb: "/space/v1/img/projects/shardkv.webp",
              large: "/space/v1/img/projects/shardkv-lg.webp",
              w: 1400,
              h: 583
            },
            link: null,
            github: null
          },
          {
            title: "Paxos-based Key/Value Service",
            summary: "",
            body: "A fault-tolerant distributed key/value storage system built on top of a custom implementation of the Paxos consensus algorithm. The system eliminates the need for a centralized coordinator by allowing any replica to accept client requests while ensuring all operations are executed in a globally consistent order. A layered architecture separates concerns between the Paxos protocol, a replicated state machine (RSM) log, and the application-level key/value store. Each client request (Get, Put, Append) is recorded as an operation in a replicated log, guaranteeing linearizable consistency and at-most-once semantics even under unreliable networks, message loss, and partial failures. The system supports concurrent consensus across multiple log instances, efficient memory reclamation through instance forgetting, and robust duplicate request detection to handle client retries across replicas.",
            tech: [
              "Go",
              "Paxos",
              "Concurrency",
              "RPC",
              "Fault Tolerance"
            ],
            image: {
              thumb: "/space/v1/img/projects/paxos.webp",
              large: "/space/v1/img/projects/paxos-lg.webp",
              w: 857,
              h: 410
            },
            link: null,
            github: null
          },
          {
            title: "Primary/Backup Key-Value Service",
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
            image: {
              thumb: "/space/v1/img/projects/primary-backup.webp",
              large: "/space/v1/img/projects/primary-backup-lg.webp",
              w: 1038,
              h: 462
            },
            link: null,
            github: null
          },
          {
            title: "MapReduce Framework",
            summary: "",
            body: "Built a fault-tolerant MapReduce framework from scratch in Python, enabling distributed execution of large-scale data processing jobs across multiple worker nodes. Designed a Manager-Worker architecture with custom TCP/UDP socket communication for job scheduling, worker coordination, and heartbeat-based failure detection. Implemented streaming map and reduce pipelines using subprocesses to ensure O(1) memory usage, along with hash-based partitioning and external sorting for scalable data shuffling. Engineered automatic task reassignment for failed workers and a concurrent scheduling system that maximizes parallelism while maintaining correctness across non-deterministic execution.",
            tech: [
              "Python",
              "Sockets (TCP/UDP)",
              "Multithreading",
              "Unix"
            ],
            image: {
              thumb: "/space/v1/img/projects/mapreduce.webp",
              large: "/space/v1/img/projects/mapreduce-lg.webp",
              w: 1400,
              h: 611
            },
            link: null,
            github: null
          },
          {
            title: "LC-2K Cache Simulator",
            summary: "",
            body: "Implemented a cycle-integrated LC-2K cache simulator supporting configurable block size, associativity, and set count. Modeled unified instruction/data cache with write-back and write-allocate policies and LRU replacement. Handled instruction fetch, load, and store requests through a cache_access interface with correct miss handling, block transfers between memory and cache, and dirty eviction logic. Logged all cache-to-processor and memory transfer actions while maintaining accurate cache state and statistics.",
            tech: [
              "C",
              "Computer Architecture",
              "LRU"
            ],
            image: {
              thumb: "/space/v1/img/projects/cache.webp",
              large: "/space/v1/img/projects/cache-lg.webp",
              w: 1400,
              h: 861
            },
            link: null,
            github: null
          },
          {
            title: "LC-2K Pipeline Simulator",
            summary: "",
            body: "Built a cycle-accurate LC-2K pipeline simulator modeling IF, ID, EX, MEM, and WB stages with full pipeline register state tracking. Implemented data forwarding and load-use stalling to resolve hazards, along with branch prediction and squash logic for control hazards. Ensured correct halt behavior at MEM/WB stage and simulated non-forwarding register file timing. Focused on accurate cycle-by-cycle execution of overlapping instructions.",
            tech: [
              "C",
              "Computer Architecture"
            ],
            image: {
              thumb: "/space/v1/img/projects/pipeline.webp",
              large: "/space/v1/img/projects/pipeline-lg.webp",
              w: 1400,
              h: 651
            },
            link: null,
            github: null
          },
          {
            title: "Advanced Assembler and Linker",
            summary: "",
            body: "Built an LC-2K assembler and linker for multi-file programs, handling label resolution, symbol/relocation tables, and executable generation. Also implemented a recursive assembly function using stack frames and JALR to compute combination(n,r), demonstrating low-level control flow, memory management, and function calls.",
            tech: [
              "C",
              "Assembly"
            ],
            image: {
              thumb: "/space/v1/img/projects/linker.webp",
              large: "/space/v1/img/projects/linker-lg.webp",
              w: 1400,
              h: 706
            },
            link: null,
            github: null
          },
          {
            title: "Assembler, Simulator, and Assembly-Language Multiplication",
            summary: "",
            body: "Built a full LC-2K toolchain including an assembler, simulator, and assembly multiplication program. The assembler translates LC-2K assembly into machine code using a two-pass label resolution and encoding process with strict error checking. The simulator executes LC-2K machine code by decoding instructions, managing registers and memory, and simulating control flow until halt. The assembly program performs efficient shift-and-add multiplication of two 15-bit integers under tight cycle and size constraints.",
            tech: [
              "C",
              "Assembly"
            ],
            image: {
              thumb: "/space/v1/img/projects/lc2k.webp",
              large: "/space/v1/img/projects/lc2k-lg.webp",
              w: 864,
              h: 434
            },
            link: null,
            github: null
          },
          {
            title: "Pokemon",
            summary: "",
            body: "Implemented algorithms to solve the Traveling Salesman Problem (TSP) in a graph represented by x-y coordinates, utilizing a branch and bound method for optimal solutions and exploring the farthest insertion heuristic for near-optimal results. Calculated optimal paths and connections between vertices, ensuring minimal total edge weight by leveraging appropriate data structures and Prim's Algorithm. These methods collectively addressed the challenge of efficiently finding both exact and approximate solutions to TSP within given performance constraints.",
            tech: [
              "C++"
            ],
            image: {
              thumb: "/space/v1/img/projects/pokemon.webp",
              large: "/space/v1/img/projects/pokemon-lg.webp",
              w: 600,
              h: 415
            },
            link: null,
            github: null
          },
          {
            title: "281Bank",
            summary: "",
            body: "Designed and implemented a real-time bank wire transfer simulator for 281Bank, leveraging multiple data structures for efficient processing of accounts, transactions, and queries. The simulator supports various operations such as user login/logout, balance checks, and placing transactions, while ensuring fraud detection and real-time gross settlements. It handles complex transaction scenarios with transaction fees, loyalty discounts, and unique query functionalities. Emphasized the selection of appropriate data structures, runtime and storage optimization, and real-time transaction integrity, with the ability to process operations efficiently even under high load while ensuring accurate and secure transaction records.",
            tech: [
              "C++"
            ],
            image: {
              thumb: "/space/v1/img/projects/bank.webp",
              large: "/space/v1/img/projects/bank-lg.webp",
              w: 1400,
              h: 933
            },
            link: null,
            github: null
          },
          {
            title: "Stock Simulator",
            summary: "",
            body: "Designed and implemented a real-time stock market simulator using priority queues and deques for efficient data handling and market trend analysis. Acquired skills in stream-based algorithms and running median calculations, enabling the identification of optimal trading strategies in different market conditions.",
            tech: [
              "C++"
            ],
            image: {
              thumb: "/space/v1/img/projects/stock.webp",
              large: "/space/v1/img/projects/stock-lg.webp",
              w: 1080,
              h: 675
            },
            link: null,
            github: null
          },
          {
            title: "Back To The Ship",
            summary: "",
            body: "Created a maze-solver to navigate a 3D maze on a space station using breadth-first search (BFS) and depth-first search (DFS) algorithms with a focus on map and coordinate list mode input/output. Implemented BFS and DFS using a search container, handling command-line arguments with getopt_long(), and validating input. The maze included walls, floors, starting and ending points, and elevators that connect different levels. Generated the appropriate path from the starting location to the spacecraft hangar by marking the route taken in the specified format. Emphasized efficient algorithm implementation, error checking, and good coding practices.",
            tech: [
              "C++",
              "Depth First Search (DFS)",
              "Breadth First Search (BFS)"
            ],
            image: {
              thumb: "/space/v1/img/projects/maze.webp",
              large: "/space/v1/img/projects/maze-lg.webp",
              w: 700,
              h: 392
            },
            link: null,
            github: null
          },
          {
            title: "Emacs Clone",
            summary: "",
            body: "Developed a terminal-based text editor utilizing doubly-linked lists for efficient text manipulation. Implemented dynamic memory management and iterator functionality to support features like cursor movement, text insertion, and deletion. Built and test a TextBuffer class, ensuring robust performance through unit testing and interactive debugging, ultimately creating a functional, efficient text editor from scratch.",
            tech: [
              "C++"
            ],
            image: {
              thumb: "/space/v1/img/projects/emacs.webp",
              large: "/space/v1/img/projects/emacs-lg.webp",
              w: 612,
              h: 563
            },
            link: null,
            github: null
          },
          {
            title: "Euchre Simulator",
            summary: "",
            body: "Recreated the popular game Euchre on C++.",
            tech: [
              "C++",
              "OOP"
            ],
            image: {
              thumb: "/space/v1/img/projects/euchre.webp",
              large: "/space/v1/img/projects/euchre-lg.webp",
              w: 1400,
              h: 730
            },
            link: null,
            github: null
          }
        ]
      }
    ]
  },
  experience: {
    roles: [
      {
        dates: "Dec 2026-Now",
        org: "Los Alamos National Laboratory",
        logo: "/space/v1/img/logos/lanl.webp",
        role: "Research Engineer",
        team: "Monte Carlo Neutronics, Agents",
        place: "Los Alamos, NM",
        current: true,
        note: null
      },
      {
        dates: "Aug 2026-Now",
        org: "University of Michigan CSE",
        logo: "/space/v1/img/logos/michigan.webp",
        role: "Instructional Aide",
        team: "EECS 491: Distributed Systems",
        place: "Ann Arbor, MI",
        current: true,
        note: "One of 8 instructional aides for 240+ students: weekly office hours, plus exam and homework questions that reinforce key concepts. Leads weekly discussions for 40+ students on concurrency, distributed scaling, replication and consensus (Primary/Backup, Paxos) and consistency models (Linearizability, CAP/PACELC)."
      },
      {
        dates: "Aug 2026-Now",
        org: "Michigan Blockchain",
        logo: "/space/v1/img/logos/mb.webp",
        role: "Head of Research",
        team: "Investment Researcher, Jan 2025-Aug 2026",
        place: "Ann Arbor, MI",
        current: true,
        note: "Head of Research since August 2026; Investment Researcher from January 2025. $50M+ AUM. Ranked #1 of 19 schools for the 2025 academic year with 60%+ returns."
      },
      {
        dates: "Sep 2024-Now",
        org: "AIMS Lab",
        logo: "/space/v1/img/logos/aims.webp",
        role: "AI/ML Research Assistant",
        team: "University of Michigan",
        place: "Ann Arbor, MI",
        current: true,
        note: "Co-authored NuclearDiffusion: Text-to-Image Foundation Models for Learning Nuclear Energy Concepts, a domain-specific fine-tuning pathway for open-source diffusion models. Engineered a multi-modal extraction pipeline (CLIP embeddings, tiered LLM validation) that processed 262,000+ unstructured assets with 97%+ noise reduction at under $0.001 per artifact."
      },
      {
        dates: "May-Aug 2026",
        org: "Coinbase",
        logo: "/space/v1/img/logos/coinbase.webp",
        role: "Software Engineer Intern",
        team: "Platform Infrastructure",
        place: "San Francisco, CA",
        current: false,
        note: "Architected a new OCI-based deployment infrastructure, expanding deploy coverage to ~99% across Kubernetes workloads, S3 static assets, AWS SAM applications, Bedrock AgentCore resources and Auto Scaling Groups. Content-addressed OCI layer deduplication skips 70%+ of registry bytes and makes end-to-end deploys 25x faster over gRPC."
      },
      {
        dates: "May-Aug 2025",
        org: "Amazon Web Services",
        logo: "/space/v1/img/logos/amazon.webp",
        role: "Software Development Engineer Intern",
        team: "AWS Glue Systems Development",
        place: "New York, NY",
        current: false,
        note: "Invented an automated mechanism to securely forward 5B+ Glue log streams across accounts from 80+ connectors, and built a platform for centralized data visualization and query management on Athena and DynamoDB. Scaled it to 35+ regions with a CDK pipeline for full Region Launch Automation."
      }
    ],
    education: {
      school: "University of Michigan",
      logo: "/space/v1/img/logos/michigan.webp",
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
          short: null,
          logo: "/space/v1/img/logos/yc.webp",
          role: ""
        },
        {
          name: "Tau Beta Pi",
          short: null,
          logo: "/space/v1/img/logos/tbp.webp",
          role: "Distinguished Active"
        },
        {
          name: "Michigan Blockchain",
          short: null,
          logo: "/space/v1/img/logos/mb.webp",
          role: "Head of Research"
        },
        {
          name: "Korean-American Scientists and Engineers Association",
          short: "KSEA",
          logo: "/space/v1/img/logos/ksea.webp",
          role: "Engineering Committee"
        },
        {
          name: "Michigan Data Science Team",
          short: "MDST",
          logo: "/space/v1/img/logos/mdst.webp",
          role: ""
        },
        {
          name: "Michigan Student Artificial Intelligence Lab",
          short: "MSAIL",
          logo: "/space/v1/img/logos/msail.webp",
          role: ""
        }
      ]
    },
    skills: [
      {
        group: "Languages",
        items: [
          {
            name: "C",
            icon: {
              tile: 0
            }
          },
          {
            name: "C++",
            icon: {
              tile: 1
            }
          },
          {
            name: "Python",
            icon: {
              tile: 2
            }
          },
          {
            name: "Go",
            icon: {
              tile: 3
            }
          },
          {
            name: "TypeScript",
            icon: {
              tile: 4
            }
          },
          {
            name: "JavaScript",
            icon: {
              tile: 5
            }
          },
          {
            name: "SQL",
            icon: {
              tile: 6
            }
          },
          {
            name: "HTML5",
            icon: {
              tile: 7
            }
          },
          {
            name: "CSS3",
            icon: {
              tile: 8
            }
          },
          {
            name: "HCL",
            icon: {
              tile: 9
            }
          },
          {
            name: "LaTeX",
            icon: {
              tile: 10
            }
          }
        ]
      },
      {
        group: "Backend",
        items: [
          {
            name: "Node.js",
            icon: {
              tile: 11
            }
          },
          {
            name: "Express.js",
            icon: {
              tile: 12
            }
          },
          {
            name: "Flask",
            icon: {
              tile: 13
            }
          },
          {
            name: "FastAPI",
            icon: {
              tile: 14
            }
          },
          {
            name: "PostgreSQL",
            icon: {
              tile: 15
            }
          },
          {
            name: "Supabase",
            icon: {
              tile: 16
            }
          },
          {
            name: "AWS Athena",
            icon: {
              tile: 17
            }
          },
          {
            name: "AWS DynamoDB",
            icon: {
              tile: 18
            }
          }
        ]
      },
      {
        group: "Data Science",
        items: [
          {
            name: "Pandas",
            icon: {
              tile: 19
            }
          },
          {
            name: "NumPy",
            icon: {
              tile: 20
            }
          },
          {
            name: "Plotly",
            icon: {
              tile: 21
            }
          },
          {
            name: "Scikit-Learn",
            icon: {
              tile: 22
            }
          },
          {
            name: "AWS Glue",
            icon: {
              tile: 23
            }
          }
        ]
      },
      {
        group: "AI/ML",
        items: [
          {
            name: "PyTorch",
            icon: {
              tile: 24
            }
          },
          {
            name: "TensorFlow",
            icon: {
              tile: 25
            }
          },
          {
            name: "OpenCV",
            icon: {
              tile: 26
            }
          }
        ]
      },
      {
        group: "Frontend",
        items: [
          {
            name: "React",
            icon: {
              tile: 27
            }
          },
          {
            name: "Next.js",
            icon: {
              tile: 28
            }
          },
          {
            name: "TailwindCSS",
            icon: {
              tile: 29
            }
          },
          {
            name: "MaterialUI",
            icon: {
              tile: 30
            }
          },
          {
            name: "AceternityUI",
            icon: {
              tile: 31
            }
          },
          {
            name: "Framer Motion",
            icon: {
              tile: 32
            }
          }
        ]
      },
      {
        group: "Infrastructure",
        items: [
          {
            name: "Docker",
            icon: {
              tile: 33
            }
          },
          {
            name: "Kubernetes",
            icon: {
              tile: 34
            }
          },
          {
            name: "Terraform",
            icon: {
              tile: 35
            }
          },
          {
            name: "OCI",
            icon: {
              tile: 36
            }
          }
        ]
      },
      {
        group: "Cloud Architecture",
        items: [
          {
            name: "AWS EC2",
            icon: {
              tile: 37
            }
          },
          {
            name: "AWS ELB",
            icon: {
              tile: 38
            }
          },
          {
            name: "AWS ECS",
            icon: {
              tile: 39
            }
          },
          {
            name: "AWS Fargate",
            icon: {
              tile: 40
            }
          },
          {
            name: "AWS Route53",
            icon: {
              tile: 41
            }
          },
          {
            name: "AWS Certificate Manager",
            icon: {
              tile: 42
            }
          }
        ]
      },
      {
        group: "Developer Tools",
        items: [
          {
            name: "Git",
            icon: {
              tile: 43
            }
          },
          {
            name: "GitHub",
            icon: {
              tile: 44
            }
          },
          {
            name: "VSCode",
            icon: {
              tile: 45
            }
          },
          {
            name: "Bash",
            icon: {
              tile: 46
            }
          },
          {
            name: "Jupyter",
            icon: {
              tile: 47
            }
          },
          {
            name: "Postman",
            icon: {
              tile: 48
            }
          },
          {
            name: "Valgrind",
            icon: {
              tile: 54
            }
          },
          {
            name: "Vercel",
            icon: {
              tile: 49
            }
          },
          {
            name: "Claude Code",
            icon: {
              tile: 50
            }
          },
          {
            name: "AWS CDK",
            icon: {
              tile: 51
            }
          },
          {
            name: "AWS CloudWatch",
            icon: {
              tile: 52
            }
          },
          {
            name: "AWS IAM",
            icon: {
              tile: 53
            }
          }
        ]
      }
    ]
  }
};
