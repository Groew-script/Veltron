@echo off
chcp 65001 >nul
rem Vai para a pasta onde este ficheiro esta, para o resto funcionar sempre.
cd /d "%~dp0"

rem 1) O Node.js tem de estar instalado.
where node >nul 2>nul
if errorlevel 1 (
  echo O Node.js nao esta instalado. Instala em https://nodejs.org e tenta de novo.
  pause
  exit /b 1
)

rem 2) Se a pasta node_modules nao existir, instala as bibliotecas.
if not exist node_modules (
  echo A instalar as bibliotecas, espera um pouco...
  call npm install
)

rem 3) Se o .env nao existir, cria a partir do modelo.
if not exist .env copy .env.example .env >nul

rem 4) Se a chave ainda estiver vazia ou com os pontinhos, abre o .env para colares a chave.
findstr /R /C:"^GEMINI_API_KEY=$" /C:"^GEMINI_API_KEY=\.\.\.\.\.\.$" .env >nul
if not errorlevel 1 (
  echo.
  echo Falta a tua chave do Gemini. Vou abrir o ficheiro .env.
  echo Cola a chave a seguir a GEMINI_API_KEY=, grava e fecha o Bloco de Notas.
  notepad .env
)

echo.
echo A iniciar o Veltron em http://localhost:3000 ...
echo (Para parar, carrega Ctrl+C ou fecha esta janela.)
call npm start
pause
