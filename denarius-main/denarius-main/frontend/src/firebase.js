import { initializeApp } from "firebase/app";
import { getDatabase } from "firebase/database";
import { getAuth } from "firebase/auth";

// TODO: O usuário deve preencher essas credenciais com as do projeto Firebase dele
const firebaseConfig = {
  apiKey: "AIzaSyByrTjNNAmrwbnrj8UGpSCy81-YRA9gfdc",
  authDomain: "jogo-tabuleiro-30f50.firebaseapp.com",
  databaseURL: "https://jogo-tabuleiro-30f50-default-rtdb.firebaseio.com",
  projectId: "jogo-tabuleiro-30f50",
  storageBucket: "jogo-tabuleiro-30f50.firebasestorage.app",
  messagingSenderId: "156422759603",
  appId: "1:155422759603:web:19cf62799acef05dadeec6"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const auth = getAuth(app);

export { app, db, auth };
