// ~/quizpreet/server/index.js

const path = require('path');
const express = require('express');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const PORT = process.env.PORT || 3000;
const clientDistPath = path.join(__dirname, '../client/dist');

app.use(cors());
app.use(express.json());

app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', message: 'Server Realtime Quizpreet Berjalan!' });
});

app.get('/sw.js', (req, res) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Service-Worker-Allowed', '/');
    res.sendFile(path.join(clientDistPath, 'sw.js'));
});

app.use(express.static(clientDistPath));

const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: true,
        methods: ["GET", "POST"]
    }
});

const activeLobbies = {};
const activeGroupLobbies = {};
const onlineUsers = {};
// Pemantau ringan berbasis Socket.IO untuk room Duel 1v1 yang disimpan di Firestore
const duelWatchers = {};
// Antrean pencarian lawan acak real-time antar pemain
let randomMatchQueue = [];

const DUEL_POINTS_CORRECT = 10;
const DUEL_POINTS_WRONG = 5;
const DUEL_HEARTBEAT_TIMEOUT_MS = 4800;
const DUEL_PAUSE_GRACE_MS = 25000;
const DUEL_REVEAL_DELAY_MS = 2200;
const DUEL_BUZZ_ANSWER_MS = 60000;
const DUEL_RACE_ROUND_MS = 60000;

function generateRoomId() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let result = '';
    for (let i = 0; i < 6; i++) {
        result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
}

function normalizeAnswerText(raw) {
    return String(raw ?? '')
        .replace(/<[^>]*>/g, '')
        .replace(/\$/g, '')
        .replace(/&nbsp;/gi, ' ')
        .toLowerCase()
        .replace(/,/g, '.')
        .replace(/\s+/g, ' ')
        .trim();
}

function sanitizeDuelQuestion(q) {
    if (!q) return null;
    return {
        id: q.id,
        question: q.question,
        options: q.inputType === 'choice' ? q.options : [],
        inputType: q.inputType,
        answerLength: q.answerLength || 1,
    };
}

function serializeLobbyPublic(lobby) {
    if (!lobby) return null;
    const match = lobby.match
        ? {
              status: lobby.match.status,
              currentIndex: lobby.match.currentIndex,
              totalQuestions: lobby.match.questions.length,
              mode: lobby.mode,
              scores: { ...lobby.match.scores },
              correctCounts: { ...lobby.match.correctCounts },
              wrongCounts: { ...lobby.match.wrongCounts },
              roundPhase: lobby.match.roundPhase,
              buzzedByUid: lobby.match.buzzedByUid || null,
              buzzedByName: lobby.match.buzzedByName || null,
              attemptedUids: [...(lobby.match.attemptedUids || [])],
              answeredUids: Object.keys(lobby.match.answers || {}),
              roundEndsAt: lobby.match.roundEndsAt || null,
              currentQuestion: sanitizeDuelQuestion(lobby.match.questions[lobby.match.currentIndex]),
              lastReveal: lobby.match.lastReveal || null,
              pausedByUid: lobby.match.pausedByUid || null,
              pausedByName: lobby.match.pausedByName || null,
              pauseReason: lobby.match.pauseReason || null,
              pauseDeadlineAt: lobby.match.pauseDeadlineAt || null,
              winnerUid: lobby.match.winnerUid || null,
              forfeitByUid: lobby.match.forfeitByUid || null,
              isDraw: Boolean(lobby.match.isDraw),
              playerHealth: lobby.match.playerHealth,
          }
        : null;

    return {
        roomId: lobby.roomId,
        status: lobby.status,
        subject: lobby.subject,
        subjectName: lobby.subjectName,
        level: lobby.level,
        levelLabel: lobby.levelLabel,
        mode: lobby.mode,
        questionCount: lobby.questionCount,
        host: lobby.host
            ? {
                  uid: lobby.host.uid,
                  name: lobby.host.name,
                  photoURL: lobby.host.photoURL || '',
                  isReady: Boolean(lobby.host.isReady),
              }
            : null,
        challenger: lobby.challenger
            ? {
                  uid: lobby.challenger.uid,
                  name: lobby.challenger.name,
                  photoURL: lobby.challenger.photoURL || '',
                  isReady: Boolean(lobby.challenger.isReady),
              }
            : null,
        match,
    };
}

function clearLobbyTimers(lobby) {
    if (!lobby) return;
    if (lobby._advanceTimer) {
        clearTimeout(lobby._advanceTimer);
        lobby._advanceTimer = null;
    }
}

function finishDuelMatch(lobby, { forfeitByUid = null } = {}) {
    if (!lobby || !lobby.match) return;
    clearLobbyTimers(lobby);
    const m = lobby.match;
    const hostUid = lobby.host?.uid;
    const chalUid = lobby.challenger?.uid;

    let winnerUid = null;
    let isDraw = false;

    if (forfeitByUid) {
        winnerUid = forfeitByUid === hostUid ? chalUid : hostUid;
    } else {
        const hostScore = Number(m.scores[hostUid] || 0);
        const chalScore = Number(m.scores[chalUid] || 0);
        if (hostScore > chalScore) winnerUid = hostUid;
        else if (chalScore > hostScore) winnerUid = chalUid;
        else isDraw = true;
    }

    lobby.status = 'finished';
    m.status = 'finished';
    m.roundPhase = 'finished';
    m.winnerUid = winnerUid;
    m.forfeitByUid = forfeitByUid;
    m.isDraw = isDraw;
    m.pausedByUid = null;
    m.pausedByName = null;
    m.pauseReason = null;
    m.pauseDeadlineAt = null;
    m.roundEndsAt = null;

    io.to(lobby.roomId).emit('duel_state_update', serializeLobbyPublic(lobby));
}

function scheduleNextRound(lobby) {
    clearLobbyTimers(lobby);
    lobby._advanceTimer = setTimeout(() => {
        const active = activeLobbies[lobby.roomId];
        if (!active || !active.match) return;
        if (active.match.status === 'paused' || active.match.status === 'finished') return;

        const nextIdx = active.match.currentIndex + 1;
        if (nextIdx >= active.match.questions.length) {
            finishDuelMatch(active);
            return;
        }

        active.match.currentIndex = nextIdx;
        active.match.roundPhase = 'open';
        active.match.buzzedByUid = null;
        active.match.buzzedByName = null;
        active.match.attemptedUids = [];
        active.match.answers = {};
        active.match.lastReveal = null;
        active.match.roundEndsAt =
            active.mode === 'cepat' ? Date.now() + DUEL_RACE_ROUND_MS : null;

        io.to(active.roomId).emit('duel_state_update', serializeLobbyPublic(active));
    }, DUEL_REVEAL_DELAY_MS);
}

function revealRoundAndAdvance(lobby, reasonText = '') {
    if (!lobby || !lobby.match) return;
    const m = lobby.match;
    const currentQ = m.questions[m.currentIndex];
    const displayCorrect =
        currentQ.inputType === 'choice'
            ? currentQ.options[Number(currentQ.correctAnswer)] || currentQ.correctAnswer
            : currentQ.correctAnswer;

    m.roundPhase = 'reveal';
    m.roundEndsAt = null;
    m.lastReveal = {
        correctAnswer: displayCorrect,
        explanation: currentQ.explanation || '',
        answers: { ...m.answers },
        reason: reasonText,
    };

    io.to(lobby.roomId).emit('duel_state_update', serializeLobbyPublic(lobby));
    scheduleNextRound(lobby);
}

// Pemantau real-time koneksi / lag / AFK tiap 1 detik untuk seluruh room duel aktif
setInterval(() => {
    const now = Date.now();
    Object.values(activeLobbies).forEach((lobby) => {
        if (!lobby || !lobby.match) return;
        const m = lobby.match;
        if (m.status !== 'playing' && m.status !== 'paused') return;

        const players = [lobby.host, lobby.challenger].filter(Boolean);
        if (players.length < 2) return;

        let problemPlayer = null;
        let problemReason = 'lag';

        for (const p of players) {
            const health = m.playerHealth[p.uid];
            if (!health) continue;
            if (!health.connected) {
                problemPlayer = p;
                problemReason = 'disconnected';
                break;
            }
            if (!health.visible) {
                problemPlayer = p;
                problemReason = 'afk';
                break;
            }
            if (now - health.lastHeartbeatAt > DUEL_HEARTBEAT_TIMEOUT_MS) {
                problemPlayer = p;
                problemReason = 'lag';
                break;
            }
        }

        if (problemPlayer) {
            if (m.status === 'playing') {
                clearLobbyTimers(lobby);
                const remainingRoundMs = m.roundEndsAt ? Math.max(2000, m.roundEndsAt - now) : null;
                m.remainingRoundMs = remainingRoundMs;
                m.roundEndsAt = null;
                m.status = 'paused';
                lobby.status = 'paused';
                m.pausedByUid = problemPlayer.uid;
                m.pausedByName = problemPlayer.name || 'Pemain';
                m.pauseReason = problemReason;
                m.pauseDeadlineAt = now + DUEL_PAUSE_GRACE_MS;
                io.to(lobby.roomId).emit('duel_state_update', serializeLobbyPublic(lobby));
            } else if (m.pauseDeadlineAt && now >= m.pauseDeadlineAt) {
                finishDuelMatch(lobby, { forfeitByUid: problemPlayer.uid });
            }
            return;
        }

        // Kedua pemain kembali sehat & aktif -> langsung lanjutkan!
        if (m.status === 'paused') {
            m.status = 'playing';
            lobby.status = 'playing';
            m.pausedByUid = null;
            m.pausedByName = null;
            m.pauseReason = null;
            m.pauseDeadlineAt = null;
            if (m.remainingRoundMs) {
                m.roundEndsAt = now + m.remainingRoundMs;
                m.remainingRoundMs = null;
            }
            io.to(lobby.roomId).emit('duel_state_update', serializeLobbyPublic(lobby));
            if (m.roundPhase === 'reveal') {
                scheduleNextRound(lobby);
            }
            return;
        }

        // Cek batas waktu ronde di server
        if (m.status === 'playing' && m.roundEndsAt && now >= m.roundEndsAt) {
            if (lobby.mode === 'cepat' && m.roundPhase === 'open') {
                revealRoundAndAdvance(lobby, 'Waktu habis!');
            } else if (lobby.mode === 'rebutan' && m.roundPhase === 'buzzed') {
                const timedOutUid = m.buzzedByUid;
                if (timedOutUid) {
                    m.scores[timedOutUid] = Number(m.scores[timedOutUid] || 0) - DUEL_POINTS_WRONG;
                    m.wrongCounts[timedOutUid] = Number(m.wrongCounts[timedOutUid] || 0) + 1;
                    m.answers[timedOutUid] = { answer: '(Waktu habis)', isCorrect: false, delta: -DUEL_POINTS_WRONG };
                    if (!m.attemptedUids.includes(timedOutUid)) m.attemptedUids.push(timedOutUid);
                }
                const other = players.find((p) => p.uid !== timedOutUid);
                if (other && !m.attemptedUids.includes(other.uid)) {
                    m.buzzedByUid = other.uid;
                    m.buzzedByName = other.name || 'Lawan';
                    m.roundEndsAt = Date.now() + DUEL_BUZZ_ANSWER_MS;
                    io.to(lobby.roomId).emit('duel_state_update', serializeLobbyPublic(lobby));
                } else {
                    revealRoundAndAdvance(lobby, 'Waktu menjawab habis!');
                }
            }
        }
    });

    // Pemantau presence real-time untuk room Duel 1v1 yang disimpan di Firestore
    Object.entries(duelWatchers).forEach(([roomId, watcher]) => {
        const players = Object.values(watcher.players || {});
        if (players.length === 0) {
            delete duelWatchers[roomId];
            return;
        }
        // Bersihkan room watcher yang idle > 15 menit
        if (players.every((p) => now - p.lastPingAt > 15 * 60 * 1000)) {
            delete duelWatchers[roomId];
            return;
        }
        if (!watcher.playing || players.length < 2) return;

        let problemPlayer = null;
        let problemReason = 'lag';

        for (const p of players) {
            if (!p.connected) {
                problemPlayer = p;
                problemReason = 'disconnected';
                break;
            }
            if (!p.visible) {
                problemPlayer = p;
                problemReason = 'afk';
                break;
            }
            if (now - p.lastPingAt > DUEL_HEARTBEAT_TIMEOUT_MS) {
                problemPlayer = p;
                problemReason = 'lag';
                break;
            }
        }

        if (problemPlayer) {
            if (!watcher.pausedByUid || watcher.pausedByUid !== problemPlayer.uid || watcher.pauseReason !== problemReason) {
                watcher.pausedByUid = problemPlayer.uid;
                watcher.pauseReason = problemReason;
                io.to(`duel:${roomId}`).emit('duel_pause_broadcast', {
                    roomId,
                    pausedByUid: problemPlayer.uid,
                    pausedByName: problemPlayer.name || 'Pemain',
                    pauseReason: problemReason,
                });
            }
        } else if (watcher.pausedByUid) {
            watcher.pausedByUid = null;
            watcher.pauseReason = null;
            io.to(`duel:${roomId}`).emit('duel_resume_broadcast', { roomId });
        }
    });
}, 1000);

io.on('connection', (socket) => {
    console.log(`[SOCKET] User terhubung: ${socket.id}`);
    
    // Event saat user masuk ke halaman chat / online
    socket.on('user_online', ({ uid }) => {
        if (uid) {
            socket.uid = uid; // Simpan uid di dalam instance socket agar mudah dilacak saat disconnect
            onlineUsers[uid] = socket.id;
            
            // Broadcast daftar UID yang sedang online ke semua client yang aktif
            io.emit('list_online_users', Object.keys(onlineUsers));
            console.log(`[CHAT] User ${uid} sekarang ONLINE.`);
        }
    });

    // Event opsional jika user sengaja logout / keluar dari tab chat tanpa menutup aplikasi
    socket.on('user_offline', ({ uid }) => {
        if (uid && onlineUsers[uid] === socket.id) {
            delete onlineUsers[uid];
            io.emit('list_online_users', Object.keys(onlineUsers));
            console.log(`[CHAT] User ${uid} sekarang OFFLINE.`);
        }
    });

    // Permintaan sinkronisasi ulang daftar user online secara instan (dipakai auto-refresh lobby duel)
    socket.on('request_online_users', () => {
        socket.emit('list_online_users', Object.keys(onlineUsers));
    });

    // Antrean Cari Lawan acak 1v1 real-time
    socket.on('duel_random_queue_join', (payload = {}, ack) => {
        const {
            uid,
            name,
            photoURL = '',
            subject = 'MTK',
            subjectName = 'Matematika',
            level = 'semua',
            levelLabel = 'Semua Jalur',
            mode = 'rebutan',
            questionCount = 5,
            questions = [],
        } = payload || {};

        if (!uid) {
            if (typeof ack === 'function') ack({ ok: false, matched: false });
            return;
        }

        socket.uid = uid;
        if (!onlineUsers[uid]) {
            onlineUsers[uid] = socket.id;
            io.emit('list_online_users', Object.keys(onlineUsers));
        }

        // Bersihkan entri lama milik user ini atau socket yang sudah terputus
        randomMatchQueue = randomMatchQueue.filter(
            (entry) => entry.uid !== uid && io.sockets.sockets.get(entry.socketId)
        );

        const safeMode = mode === 'cepat' ? 'cepat' : 'rebutan';
        const safeSubject = String(subject || 'MTK').trim().toUpperCase();
        const safeLevel = String(level || 'semua').trim().toLowerCase();
        const safeCount = Math.max(5, Math.min(10, Math.floor(Number(questionCount) || 5)));
        const validQuestions = Array.isArray(questions)
            ? questions.filter((q) => q && typeof q.question === 'string' && q.question.trim())
            : [];

        // Cari lawan dengan mode sama (utamakan mapel & kategori sama, fallback mode sama)
        let matchIdx = randomMatchQueue.findIndex(
            (e) => e.mode === safeMode && e.subject === safeSubject && e.level === safeLevel
        );
        if (matchIdx === -1) {
            matchIdx = randomMatchQueue.findIndex((e) => e.mode === safeMode);
        }

        if (matchIdx !== -1) {
            const waiting = randomMatchQueue.splice(matchIdx, 1)[0];
            const waitingSocket = io.sockets.sockets.get(waiting.socketId);
            if (waitingSocket && Array.isArray(waiting.questions) && waiting.questions.length >= 5) {
                let roomId = generateRoomId();
                let guard = 0;
                while (activeLobbies[roomId] && guard < 20) {
                    roomId = generateRoomId();
                    guard += 1;
                }

                const chosenQuestions = waiting.questions.slice(0, waiting.questionCount || safeCount);
                const now = Date.now();

                activeLobbies[roomId] = {
                    roomId,
                    status: 'playing',
                    subject: waiting.subject,
                    subjectName: waiting.subjectName,
                    level: waiting.level,
                    levelLabel: waiting.levelLabel,
                    mode: waiting.mode,
                    questionCount: chosenQuestions.length,
                    host: {
                        socketId: waiting.socketId,
                        uid: waiting.uid,
                        name: waiting.name,
                        photoURL: waiting.photoURL || '',
                        isReady: true,
                    },
                    challenger: {
                        socketId: socket.id,
                        uid,
                        name: String(name || 'Pemain').trim().slice(0, 40),
                        photoURL: String(photoURL || ''),
                        isReady: true,
                    },
                    match: {
                        status: 'playing',
                        questions: chosenQuestions,
                        currentIndex: 0,
                        scores: { [waiting.uid]: 0, [uid]: 0 },
                        correctCounts: { [waiting.uid]: 0, [uid]: 0 },
                        wrongCounts: { [waiting.uid]: 0, [uid]: 0 },
                        roundPhase: 'open',
                        buzzedByUid: null,
                        buzzedByName: null,
                        attemptedUids: [],
                        answers: {},
                        lastReveal: null,
                        roundEndsAt: waiting.mode === 'cepat' ? now + DUEL_RACE_ROUND_MS : null,
                        pausedByUid: null,
                        pausedByName: null,
                        pauseReason: null,
                        pauseDeadlineAt: null,
                        winnerUid: null,
                        forfeitByUid: null,
                        isDraw: false,
                        playerHealth: {
                            [waiting.uid]: { connected: true, visible: true, lastHeartbeatAt: now },
                            [uid]: { connected: true, visible: true, lastHeartbeatAt: now },
                        },
                    },
                    createdAt: now,
                };

                waitingSocket.join(roomId);
                socket.join(roomId);
                const publicLobby = serializeLobbyPublic(activeLobbies[roomId]);

                waitingSocket.emit('duel_random_matched', { roomId, lobby: publicLobby });
                socket.emit('duel_random_matched', { roomId, lobby: publicLobby });
                if (typeof ack === 'function') {
                    ack({ ok: true, matched: true, roomId, lobby: publicLobby });
                }
                console.log(`[MATCH] Random duel ${roomId}: ${waiting.name} vs ${name}`);
                return;
            }
        }

        if (validQuestions.length >= 5) {
            randomMatchQueue.push({
                socketId: socket.id,
                uid,
                name: String(name || 'Pemain').trim().slice(0, 40),
                photoURL: String(photoURL || ''),
                subject: safeSubject,
                subjectName: String(subjectName || safeSubject).trim().slice(0, 60),
                level: safeLevel,
                levelLabel: String(levelLabel || 'Semua Jalur').trim().slice(0, 40),
                mode: safeMode,
                questionCount: Math.min(safeCount, validQuestions.length),
                questions: validQuestions,
                queuedAt: Date.now(),
            });
        }

        if (typeof ack === 'function') ack({ ok: true, matched: false, queued: true });
    });

    socket.on('duel_random_queue_leave', ({ uid } = {}) => {
        randomMatchQueue = randomMatchQueue.filter(
            (entry) => entry.socketId !== socket.id && (!uid || entry.uid !== uid)
        );
    });

    // Event indikator sedang mengetik khusus obrolan pribadi (tanpa menulis ke Firestore)
    socket.on('typing_start', (payload) => {
        const senderUid = typeof payload?.senderUid === 'string' ? payload.senderUid.trim() : '';
        const recipientUid = typeof payload?.recipientUid === 'string' ? payload.recipientUid.trim() : '';
        if (
            !senderUid ||
            !recipientUid ||
            senderUid === recipientUid ||
            senderUid.length > 128 ||
            recipientUid.length > 128
        ) {
            return;
        }
        const targetSocketId = onlineUsers[recipientUid];
        if (targetSocketId) {
            io.to(targetSocketId).emit('private_typing', { senderUid, isTyping: true });
        }
    });

    socket.on('typing_stop', (payload) => {
        const senderUid = typeof payload?.senderUid === 'string' ? payload.senderUid.trim() : '';
        const recipientUid = typeof payload?.recipientUid === 'string' ? payload.recipientUid.trim() : '';
        if (
            !senderUid ||
            !recipientUid ||
            senderUid === recipientUid ||
            senderUid.length > 128 ||
            recipientUid.length > 128
        ) {
            return;
        }
        const targetSocketId = onlineUsers[recipientUid];
        if (targetSocketId) {
            io.to(targetSocketId).emit('private_typing', { senderUid, isTyping: false });
        }
    });

    // EVENT 1: Pembuatan Room Duel 1v1 Baru oleh Host (dengan kategori, mapel, mode, jumlah soal)
    socket.on('create_room', (payload = {}, ack) => {
        const {
            uid,
            name,
            photoURL,
            subject,
            subjectName,
            level,
            levelLabel,
            mode,
            questionCount,
        } = payload || {};
        if (!uid) {
            if (typeof ack === 'function') {
                ack({ ok: false, message: 'Sesi pengguna tidak valid. Silakan login ulang.' });
            }
            return;
        }

        let roomId = generateRoomId();
        let guard = 0;
        while (activeLobbies[roomId] && guard < 20) {
            roomId = generateRoomId();
            guard += 1;
        }

        const safeMode = mode === 'cepat' ? 'cepat' : 'rebutan';
        const safeCount = Math.max(5, Math.min(10, Math.floor(Number(questionCount) || 5)));
        const safeLevel = String(level || 'semua').trim().toLowerCase();
        const defaultLevelLabels = {
            semua: 'Semua Jalur',
            fondasi: 'Fondasi',
            eksplorasi: 'Eksplorasi',
            masteri: 'Masteri',
        };
        const safeLevelLabel = String(
            levelLabel || defaultLevelLabels[safeLevel] || 'Semua Jalur'
        ).trim().slice(0, 40);

        socket.uid = uid;
        if (!onlineUsers[uid]) {
            onlineUsers[uid] = socket.id;
            io.emit('list_online_users', Object.keys(onlineUsers));
        }

        activeLobbies[roomId] = {
            roomId,
            status: 'waiting',
            subject: String(subject || 'MTK').trim().toUpperCase(),
            subjectName: String(subjectName || subject || 'Matematika').trim().slice(0, 60),
            level: safeLevel,
            levelLabel: safeLevelLabel,
            mode: safeMode,
            questionCount: safeCount,
            host: {
                socketId: socket.id,
                uid,
                name: String(name || 'Host').trim().slice(0, 40),
                photoURL: String(photoURL || ''),
                isReady: true,
            },
            challenger: null,
            match: null,
            createdAt: Date.now(),
        };

        const publicLobby = serializeLobbyPublic(activeLobbies[roomId]);
        socket.join(roomId);
        socket.emit('room_created', { roomId, lobby: publicLobby });
        if (typeof ack === 'function') {
            ack({ ok: true, roomId, lobby: publicLobby });
        }
        console.log(`[SOCKET] Room ${roomId} [${safeMode}/${safeCount}] dibuat oleh ${name}`);
    });

    // Kirim undangan duel langsung ke teman mutual online
    socket.on('duel_invite_send', (payload = {}) => {
        const {
            roomId,
            senderUid,
            senderName,
            senderPhoto,
            recipientUid,
        } = payload;
        if (!roomId || !senderUid || !recipientUid || senderUid === recipientUid) return;
        const cleanRoomId = String(roomId).trim().toUpperCase();
        const lobby = activeLobbies[cleanRoomId];
        if (!lobby || lobby.host?.uid !== senderUid || lobby.status !== 'waiting') return;

        const targetSocketId = onlineUsers[recipientUid];
        if (!targetSocketId) {
            return socket.emit('duel_invite_feedback', {
                recipientUid,
                status: 'offline',
                message: 'Teman sedang tidak aktif.',
            });
        }

        io.to(targetSocketId).emit('duel_invite_received', {
            roomId: cleanRoomId,
            senderUid,
            senderName: String(senderName || lobby.host.name || 'Teman').slice(0, 40),
            senderPhoto: String(senderPhoto || lobby.host.photoURL || ''),
            subject: lobby.subject,
            subjectName: lobby.subjectName,
            levelLabel: lobby.levelLabel,
            mode: lobby.mode,
            questionCount: lobby.questionCount,
        });

        socket.emit('duel_invite_feedback', {
            recipientUid,
            status: 'sent',
            message: 'Undangan duel terkirim.',
        });
    });

    // Teman menolak undangan beserta salah satu dari 5 alasan singkat
    socket.on('duel_invite_decline', (payload = {}) => {
        const { roomId, senderUid, declinerUid, declinerName, reason } = payload;
        if (!senderUid || !declinerUid) return;
        const targetSocketId = onlineUsers[senderUid];
        if (targetSocketId) {
            io.to(targetSocketId).emit('duel_invite_declined', {
                roomId: String(roomId || '').toUpperCase(),
                declinerUid,
                declinerName: String(declinerName || 'Teman').slice(0, 40),
                reason: String(reason || 'Lain kali ya').slice(0, 60),
            });
        }
    });

    // EVENT 2: Challenger Masuk Lewat Klik Tombol Gabung / Kode Manual / Terima Undangan
    socket.on('join_room', ({ roomId, uid, name, photoURL } = {}, ack) => {
        if (!roomId || !uid) {
            const msg = 'Kode room atau akun tidak valid.';
            if (typeof ack === 'function') ack({ ok: false, message: msg });
            return socket.emit('join_error', { message: msg });
        }
        const cleanRoomId = String(roomId).trim().toUpperCase();
        const lobby = activeLobbies[cleanRoomId];

        if (!lobby) {
            const msg = 'Kode room tidak valid atau sudah kedaluwarsa!';
            if (typeof ack === 'function') ack({ ok: false, message: msg });
            return socket.emit('join_error', { message: msg });
        }

        socket.uid = uid;
        if (lobby.host.uid === uid) {
            lobby.host.socketId = socket.id;
            if (lobby.match?.playerHealth?.[uid]) {
                lobby.match.playerHealth[uid].connected = true;
                lobby.match.playerHealth[uid].visible = true;
                lobby.match.playerHealth[uid].lastHeartbeatAt = Date.now();
            }
            socket.join(cleanRoomId);
            const publicLobby = serializeLobbyPublic(lobby);
            io.to(cleanRoomId).emit('room_updated', publicLobby);
            if (typeof ack === 'function') ack({ ok: true, roomId: cleanRoomId, lobby: publicLobby });
            return;
        }

        if (lobby.challenger && lobby.challenger.uid !== uid) {
            const msg = 'Maaf, slot pertandingan sudah penuh!';
            if (typeof ack === 'function') ack({ ok: false, message: msg });
            return socket.emit('join_error', { message: msg });
        }

        if (!lobby.challenger) {
            lobby.challenger = { socketId: socket.id, uid, name: name || 'Penantang', photoURL: photoURL || '', isReady: true };
            console.log(`[SOCKET] Challenger ${name} bergabung ke room ${cleanRoomId}`);
            socket.to(cleanRoomId).emit('challenger_joined_toast', {
                message: `${name || 'Penantang'} bergabung ke lobby duel!`
            });
        } else if (lobby.challenger.uid === uid) {
            lobby.challenger.socketId = socket.id;
            if (lobby.match?.playerHealth?.[uid]) {
                lobby.match.playerHealth[uid].connected = true;
                lobby.match.playerHealth[uid].visible = true;
                lobby.match.playerHealth[uid].lastHeartbeatAt = Date.now();
            }
        }

        socket.join(cleanRoomId);
        const publicLobby = serializeLobbyPublic(lobby);
        io.to(cleanRoomId).emit('room_updated', publicLobby);
        if (typeof ack === 'function') ack({ ok: true, roomId: cleanRoomId, lobby: publicLobby });
    });

    // EVENT 3: Sinkronisasi Otomatis Via URL Lobby / Share Link
    socket.on('get_room_status', ({ roomId, uid, name, photoURL }) => {
        if (!roomId || !uid) return;
        const cleanRoomId = String(roomId).trim().toUpperCase();
        const lobby = activeLobbies[cleanRoomId];

        if (!lobby) {
            return socket.emit('join_error', { message: 'Sesi duel tidak ditemukan atau sudah berakhir!' });
        }

        socket.join(cleanRoomId);

        if (lobby.host.uid === uid) {
            lobby.host.socketId = socket.id;
            if (lobby.match?.playerHealth?.[uid]) {
                lobby.match.playerHealth[uid].connected = true;
                lobby.match.playerHealth[uid].visible = true;
                lobby.match.playerHealth[uid].lastHeartbeatAt = Date.now();
            }
        } else if (lobby.challenger && lobby.challenger.uid === uid) {
            lobby.challenger.socketId = socket.id;
            if (lobby.match?.playerHealth?.[uid]) {
                lobby.match.playerHealth[uid].connected = true;
                lobby.match.playerHealth[uid].visible = true;
                lobby.match.playerHealth[uid].lastHeartbeatAt = Date.now();
            }
        } else if (!lobby.challenger && lobby.status === 'waiting') {
            lobby.challenger = { socketId: socket.id, uid, name: name || 'Penantang', photoURL: photoURL || '', isReady: true };
            socket.to(cleanRoomId).emit('challenger_joined_toast', {
                message: `${name || 'Penantang'} bergabung ke lobby duel!`
            });
        } else {
            return socket.emit('join_error', { message: 'Maaf, room duel ini sudah penuh atau sudah berjalan!' });
        }

        io.to(cleanRoomId).emit('room_updated', serializeLobbyPublic(lobby));
    });

    // Mulai pertandingan duel 1v1 dengan soal yang sudah diambil host dari Firestore
    socket.on('start_game_trigger', ({ roomId, uid, questions }) => {
        if (!roomId) return;
        const cleanRoomId = String(roomId).trim().toUpperCase();
        const lobby = activeLobbies[cleanRoomId];
        if (!lobby || !lobby.challenger) return;
        if (uid && lobby.host?.uid !== uid) return;

        const cleanQuestions = Array.isArray(questions)
            ? questions
                  .slice(0, 10)
                  .filter((q) => q && typeof q.question === 'string' && q.question.trim())
                  .map((q, idx) => ({
                      id: String(q.id || `dq-${idx + 1}`),
                      question: String(q.question).trim(),
                      options: Array.isArray(q.options) ? q.options.map((o) => String(o ?? '')) : [],
                      inputType: ['numpad', 'keyboard', 'choice'].includes(q.inputType)
                          ? q.inputType
                          : 'keyboard',
                      correctAnswer: String(q.correctAnswer ?? '').trim(),
                      explanation: String(q.explanation || '').trim(),
                      answerLength: Math.max(1, Number(q.answerLength) || 1),
                  }))
            : [];

        if (cleanQuestions.length < 5) {
            return socket.emit('duel_error', {
                message: 'Minimal 5 soal valid diperlukan untuk memulai duel.',
            });
        }

        const now = Date.now();
        const hostUid = lobby.host.uid;
        const chalUid = lobby.challenger.uid;

        lobby.status = 'playing';
        lobby.match = {
            status: 'playing',
            questions: cleanQuestions,
            currentIndex: 0,
            scores: { [hostUid]: 0, [chalUid]: 0 },
            correctCounts: { [hostUid]: 0, [chalUid]: 0 },
            wrongCounts: { [hostUid]: 0, [chalUid]: 0 },
            roundPhase: 'open',
            buzzedByUid: null,
            buzzedByName: null,
            attemptedUids: [],
            answers: {},
            lastReveal: null,
            roundEndsAt: lobby.mode === 'cepat' ? now + DUEL_RACE_ROUND_MS : null,
            remainingRoundMs: null,
            pausedByUid: null,
            pausedByName: null,
            pauseReason: null,
            pauseDeadlineAt: null,
            winnerUid: null,
            forfeitByUid: null,
            isDraw: false,
            playerHealth: {
                [hostUid]: { connected: true, visible: true, lastHeartbeatAt: now },
                [chalUid]: { connected: true, visible: true, lastHeartbeatAt: now },
            },
        };

        io.to(cleanRoomId).emit('game_started_broadcast', serializeLobbyPublic(lobby));
        console.log(`[DUEL] Room ${cleanRoomId} dimulai (${lobby.mode}, ${cleanQuestions.length} soal).`);
    });

    // Mode Rebutan Soal: pemain pertama yang menekan tombol langsung mengunci input
    socket.on('duel_buzz', ({ roomId, uid, questionIndex }) => {
        if (!roomId || !uid) return;
        const cleanRoomId = String(roomId).trim().toUpperCase();
        const lobby = activeLobbies[cleanRoomId];
        if (!lobby?.match || lobby.mode !== 'rebutan') return;
        const m = lobby.match;
        if (m.status !== 'playing' || m.roundPhase !== 'open') return;
        if (Number(questionIndex) !== m.currentIndex) return;
        if (m.attemptedUids.includes(uid)) return;

        const player = [lobby.host, lobby.challenger].find((p) => p && p.uid === uid);
        if (!player) return;

        m.roundPhase = 'buzzed';
        m.buzzedByUid = uid;
        m.buzzedByName = player.name || 'Pemain';
        m.roundEndsAt = Date.now() + DUEL_BUZZ_ANSWER_MS;

        io.to(cleanRoomId).emit('duel_state_update', serializeLobbyPublic(lobby));
    });

    // Pengiriman jawaban server-authoritative untuk kedua mode
    socket.on('duel_submit_answer', ({ roomId, uid, questionIndex, answerText }) => {
        if (!roomId || !uid) return;
        const cleanRoomId = String(roomId).trim().toUpperCase();
        const lobby = activeLobbies[cleanRoomId];
        if (!lobby?.match) return;
        const m = lobby.match;
        if (m.status !== 'playing') return;
        if (Number(questionIndex) !== m.currentIndex) return;

        const players = [lobby.host, lobby.challenger].filter(Boolean);
        const player = players.find((p) => p.uid === uid);
        const opponent = players.find((p) => p.uid !== uid);
        if (!player || !opponent) return;

        const currentQ = m.questions[m.currentIndex];
        if (!currentQ) return;

        const submitted = String(answerText ?? '').trim();
        if (!submitted) return;

        const isCorrect =
            currentQ.inputType === 'choice'
                ? submitted === String(currentQ.correctAnswer)
                : normalizeAnswerText(submitted) === normalizeAnswerText(currentQ.correctAnswer);

        const displayAnswer =
            currentQ.inputType === 'choice'
                ? currentQ.options[Number(submitted)] || submitted
                : submitted;

        if (lobby.mode === 'rebutan') {
            if (m.roundPhase !== 'buzzed' || m.buzzedByUid !== uid) return;

            if (isCorrect) {
                m.scores[uid] = Number(m.scores[uid] || 0) + DUEL_POINTS_CORRECT;
                m.correctCounts[uid] = Number(m.correctCounts[uid] || 0) + 1;
                m.answers[uid] = { answer: displayAnswer, isCorrect: true, delta: DUEL_POINTS_CORRECT };
                revealRoundAndAdvance(lobby, `${player.name} menjawab benar! (+${DUEL_POINTS_CORRECT})`);
            } else {
                m.scores[uid] = Number(m.scores[uid] || 0) - DUEL_POINTS_WRONG;
                m.wrongCounts[uid] = Number(m.wrongCounts[uid] || 0) + 1;
                m.answers[uid] = { answer: displayAnswer, isCorrect: false, delta: -DUEL_POINTS_WRONG };
                if (!m.attemptedUids.includes(uid)) m.attemptedUids.push(uid);

                if (!m.attemptedUids.includes(opponent.uid)) {
                    // Kesempatan rebound untuk lawan!
                    m.buzzedByUid = opponent.uid;
                    m.buzzedByName = opponent.name || 'Lawan';
                    m.roundEndsAt = Date.now() + DUEL_BUZZ_ANSWER_MS;
                    io.to(cleanRoomId).emit('duel_state_update', serializeLobbyPublic(lobby));
                } else {
                    revealRoundAndAdvance(lobby, 'Kedua pemain belum tepat.');
                }
            }
            return;
        }

        // Mode Cepat-Cepatan
        if (m.roundPhase !== 'open' || m.answers[uid]) return;
        const delta = isCorrect ? DUEL_POINTS_CORRECT : -DUEL_POINTS_WRONG;
        m.scores[uid] = Number(m.scores[uid] || 0) + delta;
        if (isCorrect) m.correctCounts[uid] = Number(m.correctCounts[uid] || 0) + 1;
        else m.wrongCounts[uid] = Number(m.wrongCounts[uid] || 0) + 1;
        m.answers[uid] = { answer: displayAnswer, isCorrect, delta };

        if (Object.keys(m.answers).length >= 2) {
            revealRoundAndAdvance(lobby, 'Kedua pemain sudah menjawab!');
        } else {
            io.to(cleanRoomId).emit('duel_state_update', serializeLobbyPublic(lobby));
        }
    });

    // Heartbeat real-time untuk deteksi lag / tab tidak aktif / AFK
    socket.on('duel_heartbeat', ({ roomId, uid, visible = true }) => {
        if (!roomId || !uid) return;
        const cleanRoomId = String(roomId).trim().toUpperCase();
        const lobby = activeLobbies[cleanRoomId];
        if (!lobby?.match?.playerHealth?.[uid]) return;
        lobby.match.playerHealth[uid].connected = true;
        lobby.match.playerHealth[uid].visible = Boolean(visible);
        lobby.match.playerHealth[uid].lastHeartbeatAt = Date.now();
    });

    // EVENT HOST KELUAR SECARA SENGAJA
    socket.on('host_leave_room', ({ roomId }) => {
        if (!roomId) return;
        const cleanRoomId = String(roomId).trim().toUpperCase();
        if (activeLobbies[cleanRoomId]) {
            clearLobbyTimers(activeLobbies[cleanRoomId]);
            io.to(cleanRoomId).emit('player_left_broadcast', { message: 'Host telah meninggalkan duel, ruangan dibubarkan!' });
            delete activeLobbies[cleanRoomId];
            console.log(`[EXIT] Room ${cleanRoomId} dihapus karena Host keluar.`);
        }
    });

    // EVENT CHALLENGER KELUAR SECARA SENGAJA
    socket.on('challenger_leave_room', ({ roomId }) => {
        if (!roomId) return;
        const cleanRoomId = String(roomId).trim().toUpperCase();
        const lobby = activeLobbies[cleanRoomId];
        if (lobby) {
            const challengerName = lobby.challenger ? lobby.challenger.name : 'Lawan';
            if (lobby.match && (lobby.match.status === 'playing' || lobby.match.status === 'paused')) {
                finishDuelMatch(lobby, { forfeitByUid: lobby.challenger?.uid });
                return;
            }
            lobby.challenger = null;
            io.to(cleanRoomId).emit('room_updated', serializeLobbyPublic(lobby));
            io.to(cleanRoomId).emit('challenger_left_notification', { message: `${challengerName} telah keluar dari lobby duel.` });
            console.log(`[EXIT] Slot penantang di room ${cleanRoomId} dikosongkan.`);
        }
    });
    
    socket.on('create_group_room', ({ uid, name, photoURL, subject, maxMembers, gameMode, matchType }) => {
        const roomId = 'GRP' + generateRoomId().substring(0, 3); // Contoh: GRPX92
        
        const newGroupLobby = {
            roomId: roomId,
            status: 'waiting',
            subject: subject,
            maxMembers: parseInt(maxMembers) || 5,
            gameMode: gameMode, // 'study' atau 'competition'
            matchType: gameMode === 'competition' ? matchType : null, // 'random' atau 'custom'
            members: [],
            teamA: [],
            teamB: []
        };

        const hostUserData = { socketId: socket.id, uid, name, photoURL, isReady: true };

        // Taruh host ke posisinya sesuai mode yang dipilih
        if (gameMode === 'study') {
            newGroupLobby.members.push(hostUserData);
        } else {
            newGroupLobby.teamA.push(hostUserData); // Default tim A untuk kompetisi
        }

        activeGroupLobbies[roomId] = newGroupLobby;
        socket.join(roomId);
        
        socket.emit('group_room_created', { roomId });
        console.log(`[GROUP] Room ${roomId} [${gameMode}] berhasil dibuat oleh ${name}`);
    });

    // 2. EVENT JOIN ROOM GROUP (KODE / LINK)
    socket.on('join_group_room', ({ roomId, uid, name, photoURL }) => {
        if (!roomId) return;
        const cleanRoomId = roomId.trim().toUpperCase();
        const lobby = activeGroupLobbies[cleanRoomId];

        if (!lobby) {
            return socket.emit('group_join_error', { message: 'Kode group lobby tidak valid atau sudah hangus!' });
        }

        const newUserData = { socketId: socket.id, uid, name, photoURL, isReady: false };

        // JIKA MODE BELAJAR BARENG (STUDY)
        if (lobby.gameMode === 'study') {
            const isExist = lobby.members.find(m => m.uid === uid);
            if (isExist) {
                isExist.socketId = socket.id; // Update socket id jika refresh
            } else {
                if (lobby.members.length >= lobby.maxMembers) {
                    return socket.emit('group_join_error', { message: 'Maaf, kuota belajar kelompok sudah penuh!' });
                }
                lobby.members.push(newUserData);
            }
        } 
        // JIKA MODE KOMPETISI
        else {
            const isHostInA = lobby.teamA.find(m => m.uid === uid);
            const isUserInB = lobby.teamB.find(m => m.uid === uid);

            if (isHostInA) isHostInA.socketId = socket.id;
            else if (isUserInB) isUserInB.socketId = socket.id;
            else {
                // User baru masuk lewat link/kode di mode kompetisi
                if (lobby.teamA.length < lobby.maxMembers) {
                    lobby.teamA.push(newUserData);
                } else if (lobby.teamB.length < lobby.maxMembers && lobby.matchType === 'custom') {
                    lobby.teamB.push(newUserData);
                } else {
                    return socket.emit('group_join_error', { message: 'Maaf, semua slot tim sudah penuh!' });
                }
            }
        }

        socket.join(cleanRoomId);
        io.to(cleanRoomId).emit('group_room_updated', lobby);
    });

    // 3. EVENT PINDAH TIM (KHUSUS MODE KOMPETISI CUSTOM)
    socket.on('switch_group_team', ({ roomId, uid, toTeam }) => {
        if (!roomId) return;
        const cleanRoomId = roomId.trim().toUpperCase();
        const lobby = activeGroupLobbies[cleanRoomId];
        if (!lobby || lobby.gameMode !== 'competition') return;

        let foundUser = null;

        // Cari user di tim A
        const idxA = lobby.teamA.findIndex(m => m.uid === uid);
        if (idxA !== -1) {
            foundUser = lobby.teamA[idxA];
            if (toTeam === 'B') {
                if (lobby.teamB.length >= lobby.maxMembers) {
                    return socket.emit('group_action_error', { message: 'Tim B sudah penuh!' });
                }
                lobby.teamA.splice(idxA, 1);
                lobby.teamB.push(foundUser);
            }
        }

        // Cari user di tim B
        const idxB = lobby.teamB.findIndex(m => m.uid === uid);
        if (idxB !== -1) {
            foundUser = lobby.teamB[idxB];
            if (toTeam === 'A') {
                if (lobby.teamA.length >= lobby.maxMembers) {
                    return socket.emit('group_action_error', { message: 'Tim A sudah penuh!' });
                }
                lobby.teamB.splice(idxB, 1);
                lobby.teamA.push(foundUser);
            }
        }

        io.to(cleanRoomId).emit('group_room_updated', lobby);
    });

    // 4. EVENT LEAVE / BUBAR RUANGAN GROUP SECARA SENGAJA
    socket.on('leave_group_room', ({ roomId, uid }) => {
        if (!roomId) return;
        const cleanRoomId = roomId.trim().toUpperCase();
        const lobby = activeGroupLobbies[cleanRoomId];
        if (!lobby) return;

        // Cek apakah yang keluar adalah pembuat room (Host)
        // Kita anggap orang pertama di members atau teamA sebagai host pembuka
        const isHost = (lobby.gameMode === 'study' && lobby.members[0]?.uid === uid) || 
                       (lobby.gameMode === 'competition' && lobby.teamA[0]?.uid === uid);

        if (isHost) {
            io.to(cleanRoomId).emit('group_room_dissolved', { message: 'Host telah membubarkan group lobby ini!' });
            delete activeGroupLobbies[cleanRoomId];
            console.log(`[GROUP] Room ${cleanRoomId} resmi dibubarkan oleh Host.`);
        } else {
            // Pemain biasa yang keluar, hapus dari list array tempat dia berada
            if (lobby.gameMode === 'study') {
                lobby.members = lobby.members.filter(m => m.uid !== uid);
            } else {
                lobby.teamA = lobby.teamA.filter(m => m.uid !== uid);
                lobby.teamB = lobby.teamB.filter(m => m.uid !== uid);
            }
            io.to(cleanRoomId).emit('group_room_updated', lobby);
            socket.leave(cleanRoomId);
        }
    });
    
    // Host/Anggota mengabarkan status Mic & Speaker mereka ke seluruh orang di room
    socket.on('update_voice_status', ({ roomId, uid, isMicOn, isSpeakerOn }) => {
        if (!roomId) return;
        const cleanRoomId = roomId.trim().toUpperCase();
        const lobby = activeGroupLobbies[cleanRoomId];
        if (!lobby) return;

        // Cari user di study mode, teamA, atau teamB untuk update status visual icon mic
        let user = null;
        if (lobby.gameMode === 'study') {
            user = lobby.members.find(m => m.uid === uid);
        } else {
            user = lobby.teamA.find(m => m.uid === uid) || lobby.teamB.find(m => m.uid === uid);
        }

        if (user) {
            user.isMicOn = isMicOn;
            user.isSpeakerOn = isSpeakerOn;
        }

        // Broadcast data terbaru agar icon mic di foto profil ter-update secara realtime
        io.to(cleanRoomId).emit('group_room_updated', lobby);
    });

    // Jalur pengiriman sinyal WebRTC (Hanya diteruskan ke target socket id tertentu)
    socket.on('webrtc_signal', ({ targetSocketId, signalData, senderUid }) => {
        io.to(targetSocketId).emit('webrtc_signal_received', {
            senderSocketId: socket.id,
            signalData: signalData,
            senderUid: senderUid
        });
    });

    // Pemantau ultra-cepat & penentu siapa tercepat klik REBUT SOAL untuk room Firestore
    socket.on('duel_watch_room', ({ roomId, uid, name, role, playing = false } = {}) => {
        if (!roomId || !uid) return;
        const cleanRoomId = String(roomId).trim().toUpperCase();
        if (!duelWatchers[cleanRoomId]) {
            duelWatchers[cleanRoomId] = {
                players: {},
                buzzLocks: {},
                playing: Boolean(playing),
                pausedByUid: null,
                pauseReason: null,
            };
        }
        const watcher = duelWatchers[cleanRoomId];
        watcher.playing = Boolean(playing);
        watcher.players[uid] = {
            socketId: socket.id,
            uid,
            name: String(name || 'Pemain').slice(0, 40),
            role: role === 'host' ? 'host' : 'challenger',
            connected: true,
            visible: true,
            lastPingAt: Date.now(),
        };
        socket.uid = uid;
        socket.join(`duel:${cleanRoomId}`);
    });

    socket.on('duel_unwatch_room', ({ roomId, uid } = {}) => {
        if (!roomId) return;
        const cleanRoomId = String(roomId).trim().toUpperCase();
        socket.leave(`duel:${cleanRoomId}`);
        const watcher = duelWatchers[cleanRoomId];
        if (!watcher) return;
        if (uid && watcher.players[uid]) {
            delete watcher.players[uid];
        }
        if (Object.keys(watcher.players).length === 0) {
            delete duelWatchers[cleanRoomId];
        }
    });

    socket.on('duel_presence_ping', ({ roomId, uid, name, visible = true, playing = true } = {}) => {
        if (!roomId || !uid) return;
        const cleanRoomId = String(roomId).trim().toUpperCase();
        if (!duelWatchers[cleanRoomId]) {
            duelWatchers[cleanRoomId] = {
                players: {},
                buzzLocks: {},
                playing: Boolean(playing),
                pausedByUid: null,
                pauseReason: null,
            };
        }
        const watcher = duelWatchers[cleanRoomId];
        watcher.playing = Boolean(playing);
        const existing = watcher.players[uid] || {};
        watcher.players[uid] = {
            ...existing,
            socketId: socket.id,
            uid,
            name: String(name || existing.name || 'Pemain').slice(0, 40),
            connected: true,
            visible: Boolean(visible),
            lastPingAt: Date.now(),
        };
        socket.join(`duel:${cleanRoomId}`);
    });

    // Arbitrase buzzer sub-milidetik: siapa paling cepat sampai di server langsung mengunci soal
    socket.on('duel_buzz_fast', ({ roomId, uid, name, questionIndex } = {}, ack) => {
        if (!roomId || !uid) {
            if (typeof ack === 'function') ack({ won: false });
            return;
        }
        const cleanRoomId = String(roomId).trim().toUpperCase();
        const qKey = String(Number(questionIndex) || 0);
        if (!duelWatchers[cleanRoomId]) {
            duelWatchers[cleanRoomId] = {
                players: {},
                buzzLocks: {},
                playing: true,
                pausedByUid: null,
                pauseReason: null,
            };
        }
        const watcher = duelWatchers[cleanRoomId];
        const existingWinner = watcher.buzzLocks[qKey];
        if (existingWinner) {
            if (typeof ack === 'function') {
                ack({ won: existingWinner.winnerUid === uid, winnerUid: existingWinner.winnerUid });
            }
            return;
        }
        const payload = {
            roomId: cleanRoomId,
            questionIndex: Number(questionIndex) || 0,
            winnerUid: uid,
            winnerName: String(name || 'Pemain').slice(0, 40),
            serverTs: Date.now(),
        };
        watcher.buzzLocks[qKey] = payload;
        io.to(`duel:${cleanRoomId}`).emit('duel_buzz_winner', payload);
        if (typeof ack === 'function') ack({ won: true, winnerUid: uid });
    });

    socket.on('duel_clear_buzz', ({ roomId, questionIndex } = {}) => {
        if (!roomId) return;
        const cleanRoomId = String(roomId).trim().toUpperCase();
        const watcher = duelWatchers[cleanRoomId];
        if (!watcher) return;
        if (questionIndex !== undefined && questionIndex !== null) {
            delete watcher.buzzLocks[String(Number(questionIndex) || 0)];
        } else {
            watcher.buzzLocks = {};
        }
    });

    // EVENT 4: Putus Koneksi -> langsung tandai offline & pause duel jika sedang bermain
    socket.on('disconnect', () => {
        randomMatchQueue = randomMatchQueue.filter((entry) => entry.socketId !== socket.id);

        if (socket.uid && onlineUsers[socket.uid] === socket.id) {
            delete onlineUsers[socket.uid];
            io.emit('list_online_users', Object.keys(onlineUsers));
            console.log(`[CHAT] User ${socket.uid} putus koneksi (OFFLINE).`);
        }

        // Tandai disconnect instan di pemantau room Firestore
        Object.entries(duelWatchers).forEach(([roomId, watcher]) => {
            Object.values(watcher.players || {}).forEach((p) => {
                if (p.socketId === socket.id) {
                    p.connected = false;
                    if (watcher.playing) {
                        watcher.pausedByUid = p.uid;
                        watcher.pauseReason = 'disconnected';
                        io.to(`duel:${roomId}`).emit('duel_pause_broadcast', {
                            roomId,
                            pausedByUid: p.uid,
                            pausedByName: p.name || 'Pemain',
                            pauseReason: 'disconnected',
                        });
                    } else {
                        io.to(`duel:${roomId}`).emit('duel_watcher_left', {
                            roomId,
                            uid: p.uid,
                            role: p.role,
                            name: p.name || 'Pemain',
                        });
                    }
                }
            });
        });

        Object.values(activeLobbies).forEach((lobby) => {
            if (!lobby || !lobby.match) return;
            if (lobby.match.status !== 'playing' && lobby.match.status !== 'paused') return;
            if (lobby.host?.socketId === socket.id && lobby.match.playerHealth?.[lobby.host.uid]) {
                lobby.match.playerHealth[lobby.host.uid].connected = false;
            }
            if (lobby.challenger?.socketId === socket.id && lobby.match.playerHealth?.[lobby.challenger.uid]) {
                lobby.match.playerHealth[lobby.challenger.uid].connected = false;
            }
        });

        setTimeout(() => {
            Object.keys(activeLobbies).forEach((roomId) => {
                const lobby = activeLobbies[roomId];
                if (!lobby || lobby.status !== 'waiting') return;

                if (lobby.host && lobby.host.socketId === socket.id) {
                    if (activeLobbies[roomId] && activeLobbies[roomId].host.socketId === socket.id) {
                        clearLobbyTimers(activeLobbies[roomId]);
                        io.to(roomId).emit('player_left_broadcast', { message: 'Host terputus, room dibubarkan otomatis!' });
                        delete activeLobbies[roomId];
                        console.log(`[SOCKET] Room ${roomId} dihapus karena Host disconnect.`);
                    }
                } else if (lobby.challenger && lobby.challenger.socketId === socket.id) {
                    if (activeLobbies[roomId] && activeLobbies[roomId].challenger.socketId === socket.id) {
                        lobby.challenger = null;
                        io.to(roomId).emit('room_updated', serializeLobbyPublic(lobby));
                        io.to(roomId).emit('challenger_left_notification', { message: 'Lawan terputus dari jaringan.' });
                        console.log(`[SOCKET] Slot penantang di room ${roomId} dikosongkan.`);
                    }
                }
            });
        }, 10000);
    });
});

app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/socket.io') && !req.path.startsWith('/api')) {
        return res.sendFile(path.join(clientDistPath, 'index.html'));
    }
    return next();
});

server.listen(PORT, '0.0.0.0', () => {
    console.log(`[BACKEND] Server Quizpreet berjalan di http://0.0.0.0:${PORT}`);
});
