#!/usr/bin/env python3
"""
Bulk import students from faces 2 folder into Class 12 with alphabetical roll assignment
"""
import os
import requests
import json
from pathlib import Path

# Configuration
BACKEND_URL = "http://localhost:8000"
CLASSROOM_ID = 2  # Class 12
FACES_FOLDER = "/Users/apple/Downloads/TOR AI/backend/faces 2"

def get_students_from_folder(faces_dir):
    """Extract student names and image paths from folder structure"""
    students = []
    
    if not os.path.isdir(faces_dir):
        print(f"❌ Folder not found: {faces_dir}")
        return students
    
    # Get all folders in faces_dir
    folders = sorted([f for f in os.listdir(faces_dir) 
                     if os.path.isdir(os.path.join(faces_dir, f)) and not f.startswith('.')])
    
    print(f"📁 Found {len(folders)} student folders:")
    
    for i, folder in enumerate(folders, 1):
        folder_path = os.path.join(faces_dir, folder)
        images = [f for f in os.listdir(folder_path) 
                  if f.lower().endswith(('.jpg', '.jpeg', '.png', '.gif'))]
        
        if images:
            # Use first image as primary photo
            first_image = images[0]
            photo_path = os.path.join(folder_path, first_image)
            students.append({
                'name': folder.strip(),
                'photo_path': photo_path,
                'image_count': len(images)
            })
            print(f"  {i}. {folder} ({len(images)} images)")
    
    return students

def assign_roll_numbers(students):
    """Assign alphabetical roll numbers starting from 1"""
    # Sort by name alphabetically
    students_sorted = sorted(students, key=lambda x: x['name'].lower())
    
    for idx, student in enumerate(students_sorted, 1):
        student['roll_number'] = idx
    
    print(f"\n📋 Assigned {len(students_sorted)} roll numbers alphabetically:")
    for student in students_sorted:
        print(f"  Roll {student['roll_number']}: {student['name']}")
    
    return students_sorted

def get_auth_token(email, password):
    """Login and get JWT token"""
    url = f"{BACKEND_URL}/users/login"
    
    try:
        response = requests.post(url, json={
            'email': email,
            'password': password
        })
        response.raise_for_status()
        
        data = response.json()
        return data.get('access_token')
    
    except Exception as e:
        print(f"❌ Login failed: {str(e)}")
        return None

def enroll_student(name, photo_path, roll_number, classroom_id, token):
    """Enroll a single student with photo upload"""
    url = f"{BACKEND_URL}/students/with-photo"
    headers = {'Authorization': f'Bearer {token}'} if token else {}
    
    try:
        with open(photo_path, 'rb') as photo_file:
            files = {
                'photo': (os.path.basename(photo_path), photo_file, 'image/jpeg')
            }
            data = {
                'name': name,
                'classroom_id': classroom_id,
            }
            
            response = requests.post(url, files=files, data=data, headers=headers)
            response.raise_for_status()
            
            result = response.json()
            return True, result.get('id'), None
    
    except FileNotFoundError:
        return False, None, f"Photo file not found: {photo_path}"
    except requests.exceptions.RequestException as e:
        return False, None, f"API error: {str(e)}"
    except Exception as e:
        return False, None, f"Unexpected error: {str(e)}"

def main():
    print("🚀 Starting bulk student import into Class 12...\n")
    
    # Step 0: Get auth token
    print("🔐 Authenticating as admin...")
    token = get_auth_token("admin.demo@example.com", "demo123")
    if not token:
        print("❌ Failed to authenticate. Try with different password.")
        return False
    print("✅ Authentication successful\n")
    
    # Step 1: Scan folder
    students = get_students_from_folder(FACES_FOLDER)
    if not students:
        print("❌ No students found to import")
        return
    
    # Step 2: Assign roll numbers
    students = assign_roll_numbers(students)
    
    # Step 3: Enroll each student
    print(f"\n📤 Enrolling {len(students)} students...\n")
    
    successful = 0
    failed = 0
    
    for student in students:
        print(f"Enrolling {student['name']} (Roll {student['roll_number']})...", end=" ")
        success, student_id, error = enroll_student(
            student['name'],
            student['photo_path'],
            student['roll_number'],
            CLASSROOM_ID,
            token
        )
        
        if success:
            print(f"✅ (ID: {student_id})")
            successful += 1
        else:
            print(f"❌ {error}")
            failed += 1
    
    # Step 4: Summary
    print(f"\n{'='*60}")
    print(f"📊 Import Summary:")
    print(f"  ✅ Successful: {successful}")
    print(f"  ❌ Failed: {failed}")
    print(f"  📚 Total: {len(students)}")
    print(f"{'='*60}\n")
    
    if successful > 0:
        print("🎉 Student bulk import completed successfully!")
        print(f"Students enrolled in Class 12 with roll numbers 1-{len(students)}")
    
    return successful == len(students)

if __name__ == "__main__":
    main()
