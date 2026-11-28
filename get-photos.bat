@echo off
echo Downloading product photos from Unsplash (needs internet)...
call npm install
call npm run images:fetch -- --provider unsplash
echo.
echo Done. Now run:  npm run dev
pause
