import React, { useEffect } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import "./index.css";
import App from "./App.jsx";
import Board from "./pages/Board.jsx";
import Submit from "./pages/Submit.jsx";
import Leaderboard from "./pages/Leaderboard.jsx";
import Bracket from "./pages/Bracket.jsx";
import Admin from "./pages/Admin.jsx";
import { bootMotion, revealAll } from "./lib/motion.js";

/** Never let a render crash leave a black screen. */
class Boundary extends React.Component {
  state = { err: null };
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err) { console.error("Demo crashed:", err); revealAll(); }
  render() {
    if (this.state.err) {
      return (
        <div style={{ padding: 40, fontFamily: "monospace", color: "#f2f2f2", background: "#000", minHeight: "100vh" }}>
          <h1 style={{ color: "#fa4c14", fontSize: 24, marginBottom: 12 }}>Demo hit a snag.</h1>
          <pre style={{ whiteSpace: "pre-wrap", color: "#7d7d7d" }}>{String(this.state.err)}</pre>
        </div>
      );
    }
    return this.props.children;
  }
}

function Root() {
  useEffect(() => bootMotion(), []);
  return (
    <BrowserRouter>
      <App>
        <Routes>
          <Route path="/" element={<Board />} />
          <Route path="/submit" element={<Submit />} />
          <Route path="/leaderboard" element={<Leaderboard />} />
          <Route path="/bracket" element={<Bracket />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </App>
    </BrowserRouter>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Boundary>
      <Root />
    </Boundary>
  </React.StrictMode>
);
