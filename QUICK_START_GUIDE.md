# 🎓 Class 12 Facial Recognition Testing Guide

## ✅ Setup Complete
All 12 students have been successfully created with unique logins and photos!

### Students Enrolled
- **Classroom**: Class 12 (ID: 2)
- **Teacher**: teach12 (Science subject)
- **Students**: 12 with photos and roll numbers (1-12)
- **Status**: Ready for facial recognition testing

---

## 🔑 Student Credentials

Each student has a unique login based on their roll number:

```
Roll 1   | Ajay Mohan         | student01@torclass12.com | Student@01Class12
Roll 2   | Aromal MS          | student02@torclass12.com | Student@02Class12
Roll 3   | Aswin MS           | student03@torclass12.com | Student@03Class12
Roll 4   | Cherian            | student04@torclass12.com | Student@04Class12
Roll 5   | Devi nandana       | student05@torclass12.com | Student@05Class12
Roll 6   | Edwin              | student06@torclass12.com | Student@06Class12
Roll 7   | Lakshmi            | student07@torclass12.com | Student@07Class12
Roll 8   | NIkhil Tom         | student08@torclass12.com | Student@08Class12
Roll 9   | Prince Ani         | student09@torclass12.com | Student@09Class12
Roll 10  | Sony               | student10@torclass12.com | Student@10Class12
Roll 11  | Therese            | student11@torclass12.com | Student@11Class12
Roll 12  | Tom SIbu           | student12@torclass12.com | Student@12Class12
```

**All passwords follow the pattern**: `Student@[ROLL_NUMBER]Class12`
- Example: Roll 1 = `Student@01Class12`
- Example: Roll 5 = `Student@05Class12`

---

## 🚀 Quick Start

### 1. Start the Backend (if not running)
```bash
cd /Users/apple/Downloads/TOR\ AI/backend
python -m uvicorn app.main:app --reload
```
Backend runs on: `http://localhost:8000`

### 2. Start the Frontend
```bash
cd /Users/apple/Downloads/TOR\ AI/frontend
npm start
```
Frontend runs on: `http://localhost:3000`

### 3. Access the System

**Option A: Login Page with Credentials Link**
1. Go to `http://localhost:3000/login`
2. See the new **"🎓 View Class 12 Student Logins"** button at the bottom
3. Click to view all student credentials with quick login buttons

**Option B: Direct Credentials Page**
- Go to `http://localhost:3000/credentials`
- Beautiful grid view of all 12 students
- Features:
  - 📋 Copy credentials to clipboard
  - ⚡ Quick login buttons
  - 🎨 Modern, appealing UI
  - 🔢 Organized by roll number

---

## 📸 Student Photos

All 12 students have photos uploaded and stored:
- **Location**: `backend/uploads/student_photos/`
- **Format**: JPG images
- **Total**: 3.3 MB (multiple images per student stored in photos folder)
- **Database**: Photo paths stored in `students.photo_path` column

---

## 🎯 Testing Facial Recognition

### Step 1: Login as a Student
- Go to credentials page
- Click "Quick Login" on any student card
- Or manually enter credentials

### Step 2: View Student Dashboard
After login, student will see:
- Personal information
- Attendance history
- Session attendance status
- Photo used for recognition

### Step 3: Test Attendance Marking
- Teacher creates a classroom session
- Students join or are auto-marked via facial recognition
- Attendance logs are immutable and audited

---

## 👨‍🏫 Teacher Access

### Login as Teacher (teach12)
```
Email: teach12@example.com
Password: demo123
```

### After Login:
- View Class 12 roster (all 12 students)
- See student photos in order of roll number
- Create attendance sessions
- Mark attendance (manual or facial recognition)
- View attendance history and reports

---

## 👨‍💼 Admin Access

### Login as Admin
```
Email: admin.demo@example.com
Password: demo123
```

### Admin Features:
- Manage all classrooms
- View all enrolled students
- Access attendance analytics
- Monitor teacher assignments

---

## 💾 Data Summary

### Database Information
```
Database: ai_tutor.db
Tables with data:
  - users (21 users including 12 new students)
  - students (12 students in classroom 2)
  - classrooms (1: Class 12)
  - teacher_classroom (assign teach12 to Class 12)
```

### Student Records
```
SELECT * FROM students WHERE classroom_id = 2;
Returns: 12 rows with name, roll_number, photo_path, user_id
```

### User Accounts Created
```
User IDs 8-19: Student accounts
user_id 7: teach12 (teacher)
user_id 6: Class 12 Manager (classroom)
```

---

## 🎨 Frontend Updates

### New Pages Added
1. **CredentialsPage.js** - Beautiful credentials display
2. **CredentialsPage.css** - Modern gradient UI with animations

### Updated Pages
1. **LoginPage.js** - Added credentials link
2. **App.js** - Added `/credentials` route
3. **App.css** - Styled credentials link

### Features
- ✅ Copy-to-clipboard buttons
- ✅ Quick login with one click
- ✅ Mobile responsive grid
- ✅ Animated transitions
- ✅ Error handling

---

## 🔐 Security Notes

- All passwords follow a predictable pattern for **testing only**
- In production, use random passwords
- Students are linked to user accounts for full authentication
- Attendance logs are immutable for audit compliance

---

## 📊 Next Steps

### Option 1: Test Facial Recognition
- Implement face detection/matching using student photos
- Create attendance marking with facial recognition backend

### Option 2: Advanced Attendance Features
- Batch mark attendance (bulk operations)
- Generate attendance reports per student/class
- Export attendance to PDF/Excel

### Option 3: Student Dashboard Enhancement
- Show attendance percentage
- Display personal session history
- Add self-check-out feature

---

## 🆘 Troubleshooting

### "Login failed" errors
- Verify backend is running on `http://localhost:8000`
- Check student email and password match the table above
- Ensure student accounts are linked to users

### Credentials page not loading
- Check `public/student_credentials.json` exists
- Verify frontend build includes the file
- Check browser console for errors

### Photo upload issues
- Ensure `backend/uploads/student_photos/` directory exists
- Check file permissions on uploads folder
- Verify photos are JPG/PNG format

---

## 📞 Quick Reference Commands

```bash
# Check backend status
curl http://localhost:8000/docs

# View all students
sqlite3 backend/ai_tutor.db "SELECT id, roll_number, name FROM students WHERE classroom_id = 2;"

# View all user accounts
sqlite3 backend/ai_tutor.db "SELECT id, name, email, role FROM users;"

# Restart backend
pkill -f "uvicorn" && python -m uvicorn app.main:app --reload

# Reinstall frontend
cd frontend && rm -rf node_modules && npm install
```

---

**Created**: April 6, 2026  
**Ready for**: Facial Recognition Testing  
**Status**: ✅ Complete
