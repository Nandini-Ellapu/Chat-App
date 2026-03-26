import express from 'express';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { Server } from 'socket.io';
import sqlite3 from 'sqlite3';
import { open } from 'sqlite';

const app = express();
const server = createServer(app);
const io = new Server(server);

const __dirname = dirname(fileURLToPath(import.meta.url));

// Database setup
const db = await open({
  filename: 'chat.db',
  driver: sqlite3.Database
});

await db.exec(`
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_offset TEXT UNIQUE,
    content TEXT
  );
`);

// Route
app.get('/', (req, res) => {
  res.sendFile(join(__dirname, 'index.html'));
});

// Socket connection
io.on('connection', async (socket) => {
  socket.on('chat message', async (msg, clientOffset, callback) => {
    let result;
    try {
      result = await db.run(
        'INSERT INTO messages (content, client_offset) VALUES (?, ?)',
        msg,
        clientOffset
      );
    } catch (e) {
      if (e.errno === 19) {
        callback();
      }
      return;
    }

    io.emit('chat message', msg, result.lastID);
    callback();
  });

  if (!socket.recovered) {
    await db.each(
      'SELECT id, content FROM messages',
      [],
      (_err, row) => {
        socket.emit('chat message', row.content, row.id);
      }
    );
  }
});

// SINGLE PORT 
const PORT = 3000;

server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});