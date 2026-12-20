// get the ninja-keys element
const ninja = document.querySelector('ninja-keys');

// add the home and posts menu items
ninja.data = [{
    id: "nav-about",
    title: "about",
    section: "Navigation",
    handler: () => {
      window.location.href = "/";
    },
  },{id: "nav-blog",
          title: "blog",
          description: "",
          section: "Navigation",
          handler: () => {
            window.location.href = "/blog/";
          },
        },{id: "nav-projects",
          title: "projects",
          description: "A growing collection of some cool projects.",
          section: "Navigation",
          handler: () => {
            window.location.href = "/projects/";
          },
        },{id: "nav-repositories",
          title: "repositories",
          description: "A selection of my open-source and academic projects on GitHub.",
          section: "Navigation",
          handler: () => {
            window.location.href = "/repositories/";
          },
        },{id: "nav-cv",
          title: "cv",
          description: "Daniel Camacho — Telecommunications Engineering · Data Analyst · Murcia, Spain.",
          section: "Navigation",
          handler: () => {
            window.location.href = "/cv/";
          },
        },{id: "dropdown-bookshelf",
              title: "bookshelf",
              description: "",
              section: "Dropdown",
              handler: () => {
                window.location.href = "/books/";
              },
            },{id: "dropdown-blog",
              title: "blog",
              description: "",
              section: "Dropdown",
              handler: () => {
                window.location.href = "/blog/";
              },
            },{id: "post-changing-my-voice-by-changing-the-sample-rate-i-d-4-5",
        
          title: "Changing my voice by changing the sample rate (I/D = 4/5)",
        
        description: "A quick look at a voice changer a classmate and I built in MATLAB for an applied DSP course. Polyphase resampling shifts the pitch, and WSOLA pulls pitch and speed apart.",
        section: "Posts",
        handler: () => {
          
            window.location.href = "/blog/2026/voice-changer-resampling/";
          
        },
      },{id: "post-how-i-got-simulink-and-an-esp32-to-speak-the-same-binary-language",
        
          title: "How I got Simulink and an ESP32 to speak the same binary language...",
        
        description: "Notes from building the serial link of my Mini-HVAC project, where a Simulink model and an ESP32 running FreeRTOS swap raw C structs over USB. What I checked in MATLAB first, what broke on the real board, and what I would change.",
        section: "Posts",
        handler: () => {
          
            window.location.href = "/blog/2026/simulink-esp32-binary-serial-protocol/";
          
        },
      },{id: "books-the-godfather",
          title: 'The Godfather',
          description: "",
          section: "Books",handler: () => {
              window.location.href = "/books/the_godfather/";
            },},{id: "projects-more-projects-coming-soon",
          title: 'More Projects Coming Soon',
          description: "Additional projects spanning data engineering, interactive dashboards, and academic research are currently being documented and will be published here soon.",
          section: "Projects",handler: () => {
              window.location.href = "/projects/coming-soon/";
            },},{id: "projects-mini-hvac-iot-system",
          title: 'Mini-HVAC IoT System',
          description: "ESP32 + Simulink Hardware-in-the-Loop Platform",
          section: "Projects",handler: () => {
              window.location.href = "/projects/sdp-minihvac/";
            },},{
        id: 'social-email',
        title: 'email',
        section: 'Socials',
        handler: () => {
          window.open("mailto:%63%61%6D%61%63%68%6F.%64%61%6E%69%65%6C%31%31@%67%6D%61%69%6C.%63%6F%6D", "_blank");
        },
      },{
        id: 'social-github',
        title: 'GitHub',
        section: 'Socials',
        handler: () => {
          window.open("https://github.com/dcamacho16", "_blank");
        },
      },{
        id: 'social-linkedin',
        title: 'LinkedIn',
        section: 'Socials',
        handler: () => {
          window.open("https://www.linkedin.com/in/daniel-camacho1197", "_blank");
        },
      },{
        id: 'social-rss',
        title: 'RSS Feed',
        section: 'Socials',
        handler: () => {
          window.open("/feed.xml", "_blank");
        },
      },{
      id: 'light-theme',
      title: 'Change theme to light',
      description: 'Change the theme of the site to Light',
      section: 'Theme',
      handler: () => {
        setThemeSetting("light");
      },
    },
    {
      id: 'dark-theme',
      title: 'Change theme to dark',
      description: 'Change the theme of the site to Dark',
      section: 'Theme',
      handler: () => {
        setThemeSetting("dark");
      },
    },
    {
      id: 'system-theme',
      title: 'Use system default theme',
      description: 'Change the theme of the site to System Default',
      section: 'Theme',
      handler: () => {
        setThemeSetting("system");
      },
    },];
