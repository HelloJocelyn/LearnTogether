# Study System (Intelligence Layer)

## 🎯 Project Goal

Build a **low-stress, AI-powered study system** that helps manage learning without increasing cognitive load.

Core principles:

* **Reduce thinking, not increase it**
* **Limit daily tasks (2–3 max)**
* **Focus on progress, not backlog**
* **Turn learning into a continuous flow**

This system evolves from a simple check-in tool into a **decision-making and planning system**.

---

## 🧠 System Overview

```text
User Input (Check-in / Notes / Courses)
            ↓
        Backend (API / Storage)
            ↓
     Intelligence Layer
    (Agents + Planning + Memory)
            ↓
   Daily Plan / Feedback / Insights
            ↓
         Frontend (UI)
```

---


## 🧠 Intelligence Layer Design

### Responsibilities

The `intelligence/` layer is responsible for:

* Understanding user input
* Organizing knowledge
* Planning daily tasks
* Providing feedback (reflection)
* Reducing cognitive overload

---

## 🤖 Core Agents

### 1. Intake Agent

**Purpose:** Structure raw input

Input:

* Study notes
* WeChat Reading highlights
* Udemy progress

Output:

```json
{
  "type": "learning",
  "topic": "linear algebra",
  "content": "...",
  "difficulty": 0.6,
  "source": "wechat_reading"
}
```

---

### 2. Knowledge Agent

**Purpose:** Organize and track knowledge

Functions:

* Summarization
* Tagging
* Knowledge linking
* Mastery estimation

Output:

```json
{
  "topic": "matrix multiplication",
  "mastery": 0.4,
  "next_review": "2026-04-05"
}
```

---

### 3. Planner Agent ⭐ (Most Important)

**Purpose:** Decide *what you should do today*

Rules:

* Max 2–3 tasks per day
* No overwhelming backlog
* Adaptive to progress

Example output:

```text
Today:

1. Linear Algebra – Matrix Multiplication (20 min)
2. AWS – IAM Basics (30 min)

Ignore everything else.
```

---

### 4. Reflection Agent

**Purpose:** Reduce stress and reinforce progress

Instead of asking:

> Did you finish?

Ask:

> What felt easy today?

Output:

```text
You made good progress on IAM.
Continue this tomorrow.
```

---

## 🔁 Daily Workflow

```text
Input → Intake Agent
      → Knowledge Agent
      → Planner Agent (daily focus)
      → User executes
      → Reflection Agent
```

---

## 🧱 Internal Structure (`intelligence/`)

```bash
intelligence/
  agents/
    intake.py
    knowledge.py
    planner.py
    reflection.py

  memory/
    vector_store.py
    state_store.py

  skills/
    summarizer.py
    scheduler.py

  core/
    orchestrator.py
```

---

## ⚙️ Tech Stack

### Backend

* Python (FastAPI recommended)
* SQLite / PostgreSQL

### Intelligence Layer

* LLM (OpenAI or compatible)
* Vector DB (FAISS or similar)


---

## 🔌 Future Extensions

* MCP integration (external tools / data sources)
* Multi-agent collaboration
* Auto-learning from behavior
* Integration with:

  * WeChat Reading
  * Udemy
  * Local notes

---

## ⚠️ Design Constraints

### MUST

* Limit daily tasks
* Keep system simple
* Prioritize usability over intelligence

### MUST NOT

* Show full backlog
* Over-engineer agents
* Add complexity too early

---

## 🚀 MVP Scope (Week 1)

* Add study input (CLI or API)
* Basic summarization
* Simple daily planner (2 tasks)
* Reflection output

---

## 🧠 Philosophy

> This is not a productivity tool.
> This is a **cognitive load reduction system**.

The goal is not to do more,
but to **make learning sustainable**.
