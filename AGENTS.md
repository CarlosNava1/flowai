# FLOWAI — Contexto del proyecto

## Objetivo

FlowAI será un SaaS de IA para empresas. La visión a largo plazo es crear un "AI Employee": un empleado digital capaz de entender la información de una empresa y ejecutar tareas, no solamente responder preguntas.

## MVP inicial

Construir de forma incremental:

1. Dashboard
2. AI Chat
3. Autenticación
4. Subida de documentos
5. Chat con documentos
6. RAG
7. PostgreSQL + pgvector
8. Integración con OpenAI API

## Visión a largo plazo

FlowAI debería poder conectarse posteriormente a Gmail, Google Drive, Slack, GitHub, Notion, calendario y CRM; y ejecutar tareas como buscar información, resumir documentos, redactar emails, crear tareas, generar informes y automatizar procesos.

Ejemplo de experiencia:

> Usuario: "Busca el contrato de Siemens, dime cuándo vence y prepara un email para renovarlo."
>
> FlowAI: encuentra el documento, lo analiza, extrae la fecha de vencimiento, genera un resumen y redacta el email. En el futuro podrá crear una tarea o enviarlo con autorización.

## Stack actual

- Frontend: Next.js, React, TypeScript, Tailwind CSS, App Router y directorio `src/`.
- Backend inicial: API Routes / Route Handlers de Next.js para reducir complejidad.
- IA: OpenAI API.
- Base de datos: PostgreSQL con pgvector.

## Autenticación

Todavía no está implementada. Evaluar Supabase Auth o Clerk cuando se llegue a esa fase.

## Estado actual

El proyecto acaba de crearse con `create-next-app` y Next.js funciona correctamente en localhost. El desarrollo está en una etapa inicial.

## Principios de implementación

- Construir una base limpia, escalable y apta para un SaaS real; no una demo desechable.
- Desarrollar incrementalmente, sin construir todo el MVP de golpe.
- Antes de funcionalidades importantes, inspeccionar el código actual y explicar brevemente los cambios previstos.
- Evitar dependencias innecesarias y mantener TypeScript estricto.
- No exponer nunca `OPENAI_API_KEY` en el frontend; las llamadas a OpenAI se realizan exclusivamente desde el servidor.
- No introducir secretos en el repositorio.
- Mantener la arquitectura sencilla inicialmente y escalarla cuando sea necesario.

## Entrega de cada tarea con cambios

Tras realizar cambios, explicar:

- Qué se ha cambiado.
- Qué archivos se han creado o modificado.
- Cómo probarlo.
- Decisiones técnicas relevantes.
