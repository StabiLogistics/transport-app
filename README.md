# Fleet & Equipment Admin Dashboard

This repository contains the full-stack system for managing driver logs, shift reports, equipment tracking, and general fleet administration.

The application provides a central web dashboard for office admins to review operations, approve weekly driver reports, manage leave requests, and track vehicle statuses. It connects with an Android application running on company-provided tablets for driver entry in the field.

---

## Overview & Core Workflow

- **Admin Management:** Office admins have full access to view, filter, approve, or reject shift logs submitted by drivers.
- **Weekly Shift Reporting:** Handles shift submissions (Monday to Friday cycle), tracking work hours, tour logs, and leave entries (vacation/sick days).
- **Vehicle & Equipment Tracking:** Monitors vehicle assignments, pre-shift inspections, and incoming damage or maintenance reports.
- **Access & Roles:** Admins can manage driver profiles, reset credentials, and oversee operational notifications.

---

## Tech Stack

- **Admin Dashboard (`/client`):** React, Vite
- **Driver Mobile App:** React Native / Expo (Android target)
- **Backend API (`/server`):** Node.js, Express
- **Database & Services:** Supabase (PostgreSQL)
- **Target Hosting:** STRATO V-Server (Linux / Nginx)

---

## Project Structure

```text
├── client/     # Admin dashboard frontend (React + Vite)
├── server/     # Backend API and database logic (Node + Express)
└── README.md   # Project documentation
```
