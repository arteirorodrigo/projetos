@echo off
chcp 65001 >nul
python "%~dp0jogadores\atualizar.py" %*
pause
