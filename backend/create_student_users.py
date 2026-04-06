#!/usr/bin/env python3
"""
Create user accounts for all students in Class 12
Generates unique email and password based on student names
"""
import requests
import json
import sqlite3

BACKEND_URL = "http://localhost:8000"
CLASSROOM_ID = 2  # Class 12

# Get admin token
def get_admin_token():
    """Get admin auth token"""
    url = f"{BACKEND_URL}/users/login"
    
    try:
        response = requests.post(url, json={
            'email': 'admin.demo@example.com',
            'password': 'demo123'
        })
        response.raise_for_status()
        data = response.json()
        return data.get('access_token')
    except Exception as e:
        print(f"❌ Failed to get admin token: {str(e)}")
        return None

def generate_credentials(name, roll_number):
    """Generate email and password from student name"""
    # Extract first and last name parts
    parts = name.strip().split()
    
    if len(parts) >= 2:
        first = parts[0].lower().replace(' ', '')
        last = parts[-1].lower().replace(' ', '')
        username = f"{first}{last}"
    else:
        username = name.lower().replace(' ', '')
    
    # Use proper domain format
    email = f"student{roll_number:02d}@torclass12.com"
    password = f"Student@{roll_number:02d}Class12"
    
    return email, password, username

def create_student_user(name, email, password, token):
    """Create a new user account"""
    url = f"{BACKEND_URL}/users/register"
    
    try:
        response = requests.post(url, json={
            'name': name,
            'email': email,
            'password': password,
            'role': 'student'
        })
        response.raise_for_status()
        data = response.json()
        return True, data.get('id'), None
    except requests.exceptions.RequestException as e:
        return False, None, f"API error: {str(e)}"
    except Exception as e:
        return False, None, f"Unexpected error: {str(e)}"

def link_student_to_user(db, student_id, user_id):
    """Link student record to user account"""
    cursor = db.cursor()
    try:
        cursor.execute("UPDATE students SET user_id = ? WHERE id = ?", (user_id, student_id))
        db.commit()
        return True
    except Exception as e:
        print(f"Error linking student to user: {e}")
        return False

def main():
    print("🚀 Creating student user accounts...\n")
    
    # Get admin token
    token = get_admin_token()
    if not token:
        print("❌ Failed to authenticate")
        return
    
    # Get students from database
    conn = sqlite3.connect('/Users/apple/Downloads/TOR AI/backend/ai_tutor.db')
    cursor = conn.cursor()
    cursor.execute('''
        SELECT id, name, roll_number FROM students 
        WHERE classroom_id = ? 
        ORDER BY roll_number
    ''', (CLASSROOM_ID,))
    students = cursor.fetchall()
    
    if not students:
        print("❌ No students found in Class 12")
        return
    
    print(f"📚 Found {len(students)} students in Class 12\n")
    
    credentials = []
    successful = 0
    failed = 0
    
    for student_id, name, roll_number in students:
        email, password, username = generate_credentials(name, roll_number)
        
        print(f"Creating account for {name} (Roll {roll_number})...", end=" ")
        
        success, user_id, error = create_student_user(name, email, password, token)
        
        if success:
            # Link student to user
            if link_student_to_user(conn, student_id, user_id):
                print(f"✅")
                credentials.append({
                    'roll_number': roll_number,
                    'name': name,
                    'email': email,
                    'password': password,
                    'user_id': user_id
                })
                successful += 1
            else:
                print(f"⚠️ (Created but not linked)")
        else:
            print(f"❌ {error}")
            failed += 1
    
    conn.close()
    
    # Display credentials
    print(f"\n{'='*70}")
    print(f"📊 Account Creation Summary:")
    print(f"  ✅ Successful: {successful}")
    print(f"  ❌ Failed: {failed}")
    print(f"{'='*70}\n")
    
    if credentials:
        print("📋 Student Credentials (for testing):\n")
        print(f"{'Roll':<6} {'Name':<20} {'Email':<30} {'Password':<20}")
        print("-" * 76)
        for cred in credentials:
            print(f"{cred['roll_number']:<6} {cred['name']:<20} {cred['email']:<30} {cred['password']:<20}")
        
        # Save to JSON for frontend
        with open('/Users/apple/Downloads/TOR AI/frontend/public/student_credentials.json', 'w') as f:
            json.dump({
                'classroom': 'Class 12',
                'students': credentials
            }, f, indent=2)
        
        print(f"\n✅ Credentials saved to frontend/public/student_credentials.json")
        print(f"   (Use for login demo display)\n")

if __name__ == "__main__":
    main()
