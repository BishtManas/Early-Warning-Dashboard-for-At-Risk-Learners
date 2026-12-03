# 🎓 Early-Warning Dashboard for At-Risk Learners

An AI-powered academic monitoring and early-warning system that helps educational institutions identify students who may be at risk of academic failure or dropping out.

The system analyzes attendance, assignment submissions, and test performance to detect early warning signs, explain risk factors, and help teachers take timely action.

---

## 📌 Problem Statement

Students rarely fail suddenly. Their attendance may decrease, assignments may remain incomplete, and test scores may gradually decline over several weeks.

However, teachers managing large numbers of students often struggle to identify these warning signs early.

**Our solution:** A centralized dashboard that monitors student performance, identifies at-risk learners, explains why they are at risk, and tracks whether teacher interventions improve their academic performance.

---

## 🎯 Project Objectives

- Identify academically struggling students before final examinations.
- Monitor attendance, assignment submissions, and test performance.
- Calculate transparent and explainable student risk scores.
- Prioritize students based on their academic risk and performance changes.
- Help teachers record and monitor support interventions.
- Evaluate student improvement after interventions.
- Visualize student performance throughout an academic semester.

---

## ✨ Key Features

### 1. 📊 Interactive Dashboard
- Total student statistics.
- High, medium, and low-risk student distribution.
- Average attendance and academic performance.
- Weekly performance trends.
- Students requiring immediate attention.

### 2. 👨‍🎓 Student Management
- Manage student information.
- Import student records using CSV files.
- Generate synthetic student datasets.
- Search and filter students.
- View individual academic records.

### 3. ⚠️ Explainable Risk Scoring
- Calculate student risk scores from 0 to 100.
- Analyze attendance, assignments, and test scores.
- Identify exact factors contributing to student risk.
- Categorize students into three risk levels.
- Provide suggested support actions.

### 4. 📈 Academic Performance Analysis
- Weekly attendance trends.
- Assignment submission trends.
- Test score analysis.
- Student performance history.
- Risk score progression.

### 5. 🩺 Intervention Tracking
- Record mentor conversations.
- Schedule extra classes.
- Track assignment support.
- Record academic counseling.
- Compare student performance before and after interventions.

### 6. ⏳ Semester Replay
- Replay academic performance week by week.
- Identify when students first become at risk.
- Visualize changes in attendance, assignments, and test scores.
- Demonstrate early detection before final examinations.

### 7. 🔔 Early-Warning Notifications
- High-risk student alerts.
- Attendance decline alerts.
- Missing assignment alerts.
- Declining test performance alerts.
- Intervention follow-up reminders.

### 8. 📑 Reports and Analytics
- Generate academic performance reports.
- Export student records.
- Generate risk analysis reports.
- Analyze intervention outcomes.
- Download reports in CSV and PDF formats.

---

## 🧮 Risk Scoring Methodology

The system uses a transparent rule-based scoring algorithm to calculate student risk.

The maximum risk score is 100.

| Risk Factor | Maximum Points |
|---|---:|
| Attendance Risk | 35 |
| Assignment Risk | 25 |
| Test Performance Risk | 40 |
| **Total** | **100** |

### Attendance Risk (35 Points)

| Attendance | Risk Points |
|---|---:|
| 85% or above | 0 |
| 75%–84% | 10 |
| 60%–74% | 22 |
| Below 60% | 35 |

### Assignment Risk (25 Points)

Based on the percentage of missed assignments.

| Missed Assignments | Risk Points |
|---|---:|
| 10% or below | 0 |
| 11%–25% | 8 |
| 26%–40% | 16 |
| Above 40% | 25 |

### Test Performance Risk (40 Points)

Based on recent test scores.

| Average Test Score | Risk Points |
|---|---:|
| 75 or above | 0 |
| 60–74 | 12 |
| 45–59 | 25 |
| Below 45 | 40 |

### Risk Categories

| Risk Score | Risk Level |
|---|---|
| 0–29 | 🟢 Low Risk |
| 30–59 | 🟡 Medium Risk |
| 60–100 | 🔴 High Risk |

**Important:** Risk scores are intended to support teacher decisions. They are not definitive predictions of failure or labels of student ability.

---

## 🛠️ Technology Stack

### Frontend
- React.js
- Vite
- TypeScript
- Tailwind CSS
- shadcn/ui
- Recharts
- Framer Motion
- Lucide React

### Backend
- Python
- FastAPI
- SQLAlchemy
- Pydantic

### Database
- MySQL
- Alembic

### Data Analysis
- Pandas
- NumPy
- Scikit-learn (optional predictive model)

---

## 🏗️ Project Architecture

```text
early-warning-dashboard/
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── ui/
│   │   │   ├── dashboard/
│   │   │   ├── charts/
│   │   │   ├── students/
│   │   │   └── layout/
│   │   │
│   │   ├── pages/
│   │   ├── hooks/
│   │   ├── services/
│   │   ├── types/
│   │   ├── utils/
│   │   ├── App.tsx
│   │   └── main.tsx
│   │
│   └── package.json
│
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   └── routes/
│   │   ├── core/
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── services/
│   │   │   ├── risk_engine.py
│   │   │   ├── data_generator.py
│   │   │   ├── analytics.py
│   │   │   └── intervention_service.py
│   │   ├── database/
│   │   └── main.py
│   │
│   ├── migrations/
│   └── requirements.txt
│
├── .env.example
├── README.md
└── docker-compose.yml
```

---

## ⚙️ Installation and Setup

### Prerequisites

Make sure you have installed:

- Python 3.10+
- Node.js 20+
- MySQL 8.0+
- Git
- npm

### 1. Clone the Repository

```bash
git clone <YOUR_REPOSITORY_URL>
```

```bash
cd early-warning-dashboard
```

### 2. Backend Setup

Navigate to the backend directory:

```bash
cd backend
```

Create a virtual environment:

```bash
python3 -m venv venv
```

Activate it:

**Linux/macOS:**

```bash
source venv/bin/activate
```

**Windows:**

```bash
venv\Scripts\activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

### 3. Database Configuration

Open MySQL:

```bash
sudo mysql -u root -p
```

Create the database:

```sql
CREATE DATABASE early_warning_db;
```

Create a `.env` file in the project root or the location expected by your backend configuration.

Example:

```env
DATABASE_URL=mysql+pymysql://root:your_password@localhost:3306/early_warning_db

SECRET_KEY=your_secret_key
```

Update the database credentials according to your MySQL configuration.

### 4. Start the Backend

From the backend directory:

```bash
uvicorn app.main:app --reload
```

Backend API:

```text
http://127.0.0.1:8000
```

Interactive API documentation:

```text
http://127.0.0.1:8000/docs
```

### 5. Frontend Setup

Open another terminal:

```bash
cd frontend
```

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Frontend:

```text
http://localhost:5173
```

---

## 🧪 Demo Dataset

The project supports synthetic student data for demonstration and testing.

The demo dataset should include:

- At least 60 learners.
- 12–16 weeks of academic records.
- Attendance percentages.
- Assignment submissions.
- Weekly test scores.
- Different academic performance patterns.

The dataset should include students who:

1. Maintain consistently good academic performance.
2. Experience declining attendance.
3. Miss multiple assignments.
4. Show declining test scores.
5. Have multiple academic warning signs.
6. Improve after teacher interventions.

This allows the system to demonstrate early detection and intervention tracking without requiring real student information.

---

## 🔄 How the System Works

```text
        Student Academic Data
                 |
                 v
        Data Collection
                 |
                 v
        Data Processing
                 |
                 v
        Risk Scoring Engine
                 |
                 v
        Risk Classification
                 |
          +------+------+
          |      |      |
          v      v      v
         Low   Medium  High
          |      |      |
          +------+------+
                 |
                 v
       Teacher Dashboard
                 |
                 v
       Support Intervention
                 |
                 v
       Performance Monitoring
                 |
                 v
       Improvement Analysis
```

---

## 🔐 Privacy and Responsible Use

- Student information must only be accessible to authorized users.
- Risk labels must never be displayed publicly.
- Risk scores must not be used to punish or discriminate against students.
- Teachers should review risk explanations before taking action.
- Synthetic data should be used for public demonstrations.
- Student data should be handled securely.

The system is designed to support teachers, not replace their professional judgment.

---

## 🚀 Future Enhancements

- Machine learning-based academic risk prediction.
- Personalized AI-generated study recommendations.
- Parent or guardian notification system.
- Email and SMS alerts.
- Integration with existing Learning Management Systems (LMS).
- Advanced student performance forecasting.
- AI-powered academic support recommendations.
- Multi-institution support.
- Mobile application.

---

## 🎯 Expected Impact

The Early-Warning Dashboard aims to:

- Identify struggling learners earlier.
- Help teachers prioritize academic support.
- Reduce delayed intervention.
- Improve student academic performance.
- Make risk assessments understandable and transparent.
- Measure the effectiveness of teacher interventions.

---

## 👨‍💻 Project Information

**Project Name:** Early-Warning Dashboard for At-Risk Learners

**Category:** EdTech / Artificial Intelligence / Learning Analytics

**Project Type:** Full-Stack Web Application

**Primary Goal:** Early identification and support of academically at-risk students.

---

## 📜 License

This project is developed for educational and academic purposes.

---

**Built with the goal of helping every student get support before it's too late. 🎓**
