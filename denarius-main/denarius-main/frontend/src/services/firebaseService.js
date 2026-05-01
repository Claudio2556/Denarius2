import { db } from '../firebase';
import { ref, set, get, update, onValue, off, push, remove } from 'firebase/database';
import { createGame, createPlayer } from '../game/gameEngine';

// Paleta de cores vibrantes para os peões (mesma ordem do gameEngine)
const PLAYER_COLORS = [
    '#e74c3c', // vermelho — host sempre pega esta
    '#3498db', // azul
    '#2ecc71', // verde
    '#f39c12', // laranja
    '#9b59b6', // roxo
    '#1abc9c', // teal
];

export const createRoom = async (roomName, maxPlayers, hostUsername, isPrivate = false, password = '') => {
    const newRoomRef = push(ref(db, 'rooms'));
    const roomId = newRoomRef.key;
    
    const initialGame = createGame(maxPlayers);
    const hostPlayer = createPlayer(hostUsername, PLAYER_COLORS[0]); // Host = vermelho
    initialGame.players.push(hostPlayer);
    
    const roomData = {
        id: roomId,
        name: roomName,
        maxPlayers,
        isPrivate,
        password, // Em produção deveria ser hash, mas para serverless simples manteremos assim
        status: 'waiting',
        host: hostUsername,
        gameState: initialGame
    };

    await set(newRoomRef, roomData);
    return roomId;
};

export const joinRoom = async (roomId, username, password = '') => {
    const roomRef = ref(db, `rooms/${roomId}`);
    const snapshot = await get(roomRef);
    if (!snapshot.exists()) throw new Error("Sala não encontrada");
    
    const roomData = snapshot.val();
    if (roomData.status !== 'waiting') throw new Error("Jogo já começou");
    if (roomData.gameState.players.length >= roomData.maxPlayers) throw new Error("Sala cheia");
    if (roomData.gameState.players.find(p => p.username === username)) throw new Error("Nome de usuário já em uso nesta sala");
    if (roomData.isPrivate && roomData.password !== password) throw new Error("Senha incorreta");

    // Atribui a próxima cor disponível da paleta (nunca branco)
    const usedColors = roomData.gameState.players.map(p => p.color);
    const color = PLAYER_COLORS.find(c => !usedColors.includes(c)) || PLAYER_COLORS[roomData.gameState.players.length % PLAYER_COLORS.length];

    const newPlayer = createPlayer(username, color);
    const updatedPlayers = [...roomData.gameState.players, newPlayer];
    
    let newStatus = 'waiting';
    if (updatedPlayers.length === roomData.maxPlayers) {
        newStatus = 'playing';
    }

    await update(roomRef, {
        'gameState/players': updatedPlayers,
        'status': newStatus,
        'gameState/status': newStatus
    });
};

export const listenToRoomState = (roomId, callback) => {
    const roomRef = ref(db, `rooms/${roomId}`);
    onValue(roomRef, (snapshot) => {
        if (snapshot.exists()) {
            callback(snapshot.val());
        } else {
            callback(null);
        }
    });
    return () => off(roomRef);
};

export const listenToRoomsList = (callback) => {
    const roomsRef = ref(db, 'rooms');
    onValue(roomsRef, (snapshot) => {
        if (snapshot.exists()) {
            const data = snapshot.val();
            const list = Object.values(data).map(r => ({
                id: r.id,
                name: r.name,
                playersCount: r.gameState?.players?.filter(p => p.isActive !== false)?.length || 0,
                maxPlayers: r.maxPlayers,
                status: r.status,
                host: r.host,             // ✅ agora incluído
                isPrivate: r.isPrivate,   // ✅ agora incluído
            }));
            callback(list);
        } else {
            callback([]);
        }
    });
    return () => off(roomsRef);
};

// Deleta uma sala específica (apenas o dono pode chamar no front)
export const deleteRoom = async (roomId) => {
    await remove(ref(db, `rooms/${roomId}`));
};

// Remove salas antigas: finalizadas, vazias, ou abandonadas (todos inativos)
export const clearOldRooms = async () => {
    const roomsRef = ref(db, 'rooms');
    const snapshot = await get(roomsRef);
    if (!snapshot.exists()) return 0;

    const data = snapshot.val();
    const toDelete = Object.values(data).filter(r => {
        const players = r.gameState?.players || [];
        const activePlayers = players.filter(p => p.isActive !== false);

        const isFinished =
            r.status === 'finished' ||
            r.gameState?.status === 'finished';

        const isAbandoned =
            (r.status === 'playing' || r.gameState?.status === 'playing') &&
            activePlayers.length === 0;

        const isEmpty =
            r.status === 'waiting' && activePlayers.length === 0;

        return isFinished || isAbandoned || isEmpty;
    });

    await Promise.all(toDelete.map(r => remove(ref(db, `rooms/${r.id}`))));
    return toDelete.length;
};

// Apaga TODAS as salas (wipe completo)
export const clearAllRooms = async () => {
    await remove(ref(db, 'rooms'));
};


export const updateGameState = async (roomId, newState) => {
    // Firebase Realtime DB não aceita propriedades "undefined". 
    // Usamos stringify com replacer para converter undefined em null.
    const cleanState = JSON.parse(JSON.stringify(newState, (k, v) => v === undefined ? null : v));
    const gameRef = ref(db, `rooms/${roomId}/gameState`);
    await set(gameRef, cleanState);
};

export const leaveRoom = async (roomId, username) => {
    const roomRef = ref(db, `rooms/${roomId}`);
    const snapshot = await get(roomRef);
    if (!snapshot.exists()) return;
    
    const roomData = snapshot.val();
    const updatedPlayers = roomData.gameState.players.map(p => 
        p.username === username ? { ...p, isActive: false } : p
    );

    await update(roomRef, {
        'gameState/players': updatedPlayers
    });
};
