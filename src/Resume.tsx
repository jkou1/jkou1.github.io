import { useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import './resume.css';

const experience = [
  {
    role: 'AI/ML App Developer', organization: 'Advantest', dates: 'March 2026 – Present',
    bullets: [
      'Developed an agentic tool-calling chatbot using llama.cpp and LangGraph, used by 30+ customers. Created a CI/CD pipeline with Jenkins, enabling cloud deployments on tagged releases. Executed tool calls in a Docker Sandbox, performed unit & integration tests with pytest.',
      'Worked with customers to create a platform for the training of custom classification & regression models, including automated feature selection suggestions for model training.',
      'Built and deployed AI inference applications on NVIDIA DGX Spark systems using Ollama and vLLM, enabling low-latency LLM serving and evaluation of open-source models.',
    ],
  },
  {
    role: 'Technical Project Manager', organization: 'SCU HCI (Human-Computer Interaction) Lab', dates: 'Sept 2025 – June 2026',
    bullets: [
      <>Managed a cross-functional team of developers &amp; designers in developing a web application for mobile app store scraping with 20+ weekly active users. Conducted code reviews, led user studies &amp; product design, and managed web deployments via AWS. <a href="https://smar-tool.org/">smar-tool.org</a></>,
    ],
  },
  {
    role: 'AI Performance Analysis Intern', organization: 'Intel', dates: 'Jul 2024 – Sept 2024',
    bullets: [
      'Analyzed performance of 10+ AI PC inference applications on cutting-edge hardware, identifying and benchmarking significant (>10%) performance gains. Consolidated reports for marketing team executives.',
    ],
  },
];

const projects = [
  {
    title: 'AI City Challenge 2025', url: 'https://github.com/jkou1/jkcv_posetrack',
    description: 'Reduced e2e inference latency of a state-of-the-art computer vision pipeline by 33%, trained and deployed on HPC clusters using SLURM.',
  },
  {
    title: 'Hack for Humanity 2026', url: 'https://devpost.com/software/openeducation',
    description: 'Created a website serving Qwen model inference through vLLM to generate quizzes, and an ElevenLabs voice agent tutor to help students study.',
  },
  {
    title: 'Compiler for C',
    description: 'Designed a compiler for the C language, implementing a lexer, parser, and x86 assembly code generation.',
  },
];

export function Resume({ back }: { back: () => void }) {
  const reduced = useReducedMotion();
  const page = useRef<HTMLElement>(null);
  useEffect(() => { page.current?.focus({ preventScroll: true }); }, []);

  return <motion.article className="resume" ref={page} tabIndex={-1} aria-labelledby="resume-name"
    initial={{ opacity: 0, scale: reduced ? 1 : .36 }}
    animate={{ opacity: 1, scale: 1 }}
    exit={{ opacity: 0, scale: reduced ? 1 : .5, transition: { duration: reduced ? 0 : .3 } }}
    transition={{ duration: reduced ? 0 : .68, ease: [.58,0,.18,1] }}>
    <nav aria-label="Résumé controls">
      <button onClick={back}>← Back</button>
      <button onClick={() => window.print()}>Print / Save PDF</button>
    </nav>
    <div className="resume-text">
      <header>
        <h1 id="resume-name">Johan Kou</h1>
        <address>
          <a href="mailto:jkou42@gmail.com">jkou42@gmail.com</a>
          <a href="tel:+16506036565">650-603-6565</a>
          <a href="https://www.linkedin.com/in/johankou/">LinkedIn</a>
          <a href="https://jkou1githubio.vercel.app/">My Website</a>
        </address>
      </header>
      <section>
        <h2>Experience</h2>
        {experience.map(job => <div className="resume-entry" key={job.role}>
          <div className="resume-line"><h3>{job.role}</h3><span>{job.dates}</span></div>
          <div className="resume-line"><strong>{job.organization}</strong><span>Santa Clara, CA</span></div>
          <ul>{job.bullets.map((bullet,i) => <li key={i}>{bullet}</li>)}</ul>
        </div>)}
      </section>
      <section>
        <h2>Projects</h2>
        {projects.map(project => <div className="resume-entry" key={project.title}>
          <h3>{project.url ? <a href={project.url}>{project.title}</a> : project.title}</h3>
          <ul><li>{project.description}</li></ul>
        </div>)}
      </section>
      <section>
        <h2>Education</h2>
        <div className="resume-entry">
          <div className="resume-line"><h3>Santa Clara University</h3><span>Sept 2025 – Jun 2027</span></div>
          <div className="resume-line"><strong>M.S. in Computer Science &amp; Engineering</strong><span>Santa Clara, CA</span></div>
          <p>Graduate Engineering Merit Scholarship</p>
        </div>
        <div className="resume-entry">
          <div className="resume-line"><h3>Santa Clara University</h3><span>Sept 2021 – Jun 2025</span></div>
          <div className="resume-line"><strong>B.S. in Computer Science &amp; Engineering</strong><span>Santa Clara, CA</span></div>
          <p>4-Year Bronco Scholarship</p>
        </div>
      </section>
      <section>
        <h2>Certifications</h2>
        <p><strong>Boot.dev</strong> — Build an AI Agent in Python</p>
        <p><strong>DeepLearning.AI</strong> — Retrieval Augmented Generation (RAG)</p>
        <p><strong>Coursera</strong> — Mathematics for Machine Learning</p>
      </section>
      <section>
        <h2>Skills</h2>
        <p><strong>Programming</strong> — Python, C/C++, TypeScript</p>
        <p><strong>Tools &amp; Platforms</strong> — Git, Linux, Docker, AWS, WSL</p>
        <p><strong>ML/AI</strong> — PyTorch, vLLM, Ollama, Computer Vision, Deep Learning</p>
      </section>
    </div>
  </motion.article>;
}
