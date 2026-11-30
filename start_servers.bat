@echo off
echo Starting Zella Hostel Application Servers...

start "Zella Hostel Backend (FastAPI)" cmd /k "cd /d %~dp0backend && .venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload"

start "Zella Hostel Frontend (Vite)" cmd /k "cd /d %~dp0frontend && npm run dev"

echo.
echo ==============================================
echo  Backend:  http://127.0.0.1:8000
echo  Frontend: http://localhost:5173
echo ==============================================
echo.
