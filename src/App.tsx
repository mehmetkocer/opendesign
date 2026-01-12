import { useEffect } from "react";
import { Routes, Route } from "react-router-dom";
import HomePage from "./pages/HomePage";
import DesignPage from "./pages/DesignPage";
import BrainstormPage from "./pages/BrainstormPage";
import Titlebar from "./components/Titlebar";
import { useSettingsStore } from "./stores/settingsStore";

function App() {
  const { loadSettings, isLoaded } = useSettingsStore();

  // Load settings once at app startup
  useEffect(() => {
    if (!isLoaded) {
      loadSettings();
    }
  }, [loadSettings, isLoaded]);

  return (
    <div className="h-screen w-screen overflow-hidden bg-canvas-bg flex flex-col">
      <Titlebar />
      <div className="flex-1 overflow-hidden">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/project/:slug" element={<DesignPage />} />
          <Route path="/project/:slug/brainstorm" element={<BrainstormPage />} />
        </Routes>
      </div>
    </div>
  );
}

export default App;
