import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import Classroom from "./scenes/Classroom.jsx";
import CoastalWorld from "./scenes/CoastalDistrict/CoastalWorld.jsx";
import Player from "./components/Player.jsx";
import CoastalPlayer from "./components/CoastalPlayer.jsx";
import RemotePlayer from "./components/RemotePlayer.jsx";
import FollowCamera from "./components/FollowCamera.jsx";
import ZoneDetector from "./components/ZoneDetector.jsx";
import ActionPrompt from "./components/ActionPrompt.jsx";
import WorldUpdater from "./components/WorldUpdater.jsx";
import Hud from "./components/Hud.jsx";
import { hazardsRegistry } from "./game/hazards.js";
import { resolveActionPrompt, sameActionPrompt } from "./game/actionPrompts.js";
import { normalizeDisasterAlert } from "./game/disasterAdapter.js";
import {
  readGameSettings,
  resetGameSettings,
  writeGameSettings,
} from "./game/gameSettings.js";
import { getTopicForContext } from "./game/learningContent.js";
import { computeSurvivalScore } from "./game/survivalScore.js";
import { EMERGENCY_PROPS, PLAYER_SPAWN } from "./scenes/classroomLayout.js";
import {
  getMissionSummary,
  mergeVisitedZones,
  summarizeMission,
} from "./game/missionProgress.js";
import {
  COASTAL_CAMERA_OFFSET,
  COASTAL_LOOK_AT_HEIGHT,
  COASTAL_MISSION,
  COASTAL_ZONES,
  COASTAL_ZONE_IDS,
} from "./game/coastalMission.js";
import {
  completeSession,
  createSession,
  getHealth,
  getMissions,
  getSessionProgress,
  updateSessionProgress,
} from "./services/api.js";
import { multiplayerClient } from "./services/multiplayer.js";
import { ambientAudio } from "./services/ambientAudio.js";
import { clearSession, readSession } from "./site/services/authStorage.js";
import { DEV_MODE, debug, debugThrottled } from "./services/debugLog.js";
import "./App.css";

const DEFAULT_MISSION = {
  code: "001",
  title: "Know Your Surroundings",
  description: "Explore the classroom before the emergency begins.",
  objective: "Explore the environment",
  mode: "TRAINING",
};

const PLAYER_NAME_KEY = "survivex.playerName";
const SESSION_KEY = "survivex.session";
const PENDING_RETRY_MS = 8000;

// Plain-language messages shown to the player. Technical details stay in the
// console/network tab, never in the UI.
const ERROR_MESSAGES = {
  offline: "Can't reach the game server right now. Check your connection, then try again.",
  expired: "Your saved session has expired. Start the mission to begin a new one.",
  failed: "We couldn't start your mission. Please try again.",
};

const COASTAL_STORAGE_KEY = "survivex.coastalZones";

function loadCoastalVisited() {
  try {
    const raw = window.sessionStorage.getItem(COASTAL_STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    const known = new Set(COASTAL_ZONE_IDS);
    return arr.filter((id) => known.has(id));
  } catch {
    return [];
  }
}

// A stable, non-secret display name per browser. The backend uses it to find
// the player's existing active session instead of creating a new one on every
// reload. If sessionStorage is unavailable we still play, just as "guest".
function getPlayerName() {
  try {
    const stored = window.sessionStorage.getItem(PLAYER_NAME_KEY);
    if (stored) return stored;

    // 12 hex characters from a UUID: unique enough that two players never share
    // a guest account, and it matches the backend's username rules.
    const random =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID().replace(/-/g, "").slice(0, 12)
        : Math.random().toString(36).slice(2, 14).padEnd(12, "0");

    const generated = `player-${random}`;
    window.sessionStorage.setItem(PLAYER_NAME_KEY, generated);
    return generated;
  } catch {
    return "guest";
  }
}

// Only the session id and its mission are persisted. Progress is never stored
// locally as the source of truth: it is always re-read from the API so the
// database stays authoritative.
function readStoredSession() {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed.sessionId !== "string" ||
      typeof parsed.missionCode !== "string"
    ) {
      return null;
    }
    return {
      ...parsed,
      sessionToken: typeof parsed.sessionToken === 'string' ? parsed.sessionToken : null,
      // Legacy guest sessions stored this before capability tokens existed.
      ownerId: typeof parsed.ownerId === 'string' ? parsed.ownerId : null,
      authenticated: Boolean(parsed.authenticated),
    };
  } catch {
    return null;
  }
}

function writeStoredSession(sessionId, missionCode, owner, token) {
  try {
    window.sessionStorage.setItem(
      SESSION_KEY,
      JSON.stringify({
        sessionId,
        missionCode,
        sessionToken: token ?? null,
        ownerId: owner?.ownerId ?? null,
        authenticated: Boolean(owner?.authenticated),
      })
    );
  } catch {
    // Private mode / quota: the session still works for this page view.
  }
}

function clearStoredSession() {
  try {
    window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Nothing to clean up if storage is unavailable.
  }
}

// The game route has no AuthProvider, so it reads the same token the site
// wrote. Only a stored safe player id is used — never a password or hash.
function currentAuthIdentity() {
  const auth = readSession();
  return auth?.player?.id ? { token: auth.token, playerId: auth.player.id } : null;
}

// A saved session must not be resumed after signing in, signing out, or
// switching accounts. Ownership comes from the server's response, not from a
// guess in the browser.
function storedSessionMatchesIdentity(stored) {
  const identity = currentAuthIdentity();

  if (!stored.authenticated && !identity) return true; // legacy guest record
  if (!stored.authenticated && identity) return false; // signed in since save
  if (stored.authenticated && !identity) return false; // signed out since save
  return stored.ownerId === identity.playerId;
}

export default function App({ onExitWorld }) {
  // Shared handle on the player's 3D group so the camera can follow it.
  const playerRef = useRef(null);

  // The single source of truth for mission progress. The percentage shown in
  // the UI is derived from this list, never stored separately.
  const [visitedZones, setVisitedZones] = useState([]);
  const [notification, setNotification] = useState(null);
  const [activeProp, setActiveProp] = useState(null);

  const [backendStatus, setBackendStatus] = useState({ loading: true });
  const [mission, setMission] = useState(DEFAULT_MISSION);
  const [missionSource, setMissionSource] = useState("local");
  const [missionState, setMissionState] = useState("loading"); // loading | backend | fallback

  // Where the player is in the session flow. The classroom is only playable in
  // "playing", which is reachable only after the API confirmed a session.
  // A stored session means there is something to restore; otherwise the player
  // starts straight at the Start Mission button.
  const [phase, setPhase] = useState(() => (readStoredSession() ? "restoring" : "idle"));
  const [sessionError, setSessionError] = useState(null);

  // Confirmed by the API. Keeping it in state means effects (multiplayer join,
  // pending-zone retry) automatically re-run when a session is restored/started.
  const [sessionId, setSessionId] = useState(null);

  // Ownership proof for progress/complete requests. New sessions use the signed
  // capability token; saved guest sessions can migrate with their stored owner
  // id once and then replace it with the token returned by the server.
  const sessionTokenRef = useRef(null);
  const legacyOwnerIdRef = useRef(null);

  const sessionAccess = useCallback((stored) => {
    const token = stored?.sessionToken || sessionTokenRef.current;
    if (token) return { sessionToken: token };

    const ownerId = stored?.ownerId || legacyOwnerIdRef.current;
    return ownerId ? { legacyOwnerId: ownerId } : {};
  }, []);

  // Phase 2A: Disaster state (none | earthquake | aftermath)
  const [disasterState, setDisasterState] = useState("none");
  const [isCovered, setIsCovered] = useState(false);
  const [nearDeskPos, setNearDeskPos] = useState(null);
  const [firesExtinguished, setFiresExtinguished] = useState(0);
  const [tookCoverDuringQuake, setTookCoverDuringQuake] = useState(false);
  const [sessionStartMs, setSessionStartMs] = useState(null);
  const [completedAtMs, setCompletedAtMs] = useState(null);
  const [dismissedCompletionFor, setDismissedCompletionFor] = useState(null);
  const [resultsOpen, setResultsOpen] = useState(false);
  const [learningTopicId, setLearningTopicId] = useState(null);
  const [paused, setPaused] = useState(false);
  const [gameSettings, setGameSettings] = useState(readGameSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const handleSettingsChange = useCallback((next) => {
    setGameSettings(writeGameSettings(next));
  }, []);

  const handleSettingsReset = useCallback(() => {
    setGameSettings(resetGameSettings());
  }, []);

  useEffect(() => {
    ambientAudio.update({
      scene,
      active: phase === "playing",
      paused: paused || settingsOpen,
      disasterActive: disasterState !== "none",
      settings: gameSettings,
    });
  }, [scene, phase, paused, settingsOpen, disasterState, gameSettings]);

  useEffect(() => () => ambientAudio.dispose(), []);

  // HUD state for hazards and action prompts
  const [hazardState, setHazardState] = useState({
    activeHazard: null,
    actionPrompt: null
  });

  // Other players in the room (for multiplayer)
  const [remotePlayers, setRemotePlayers] = useState({});
  const [multiplayerStatus, setMultiplayerStatus] = useState("idle");

  // My player ID (to filter myself from remotePlayers)
  const myPlayerId = useRef(null);

  // Mission 002 / coastal scene state
  const [scene, setScene] = useState("classroom");
  const [coastalVisited, setCoastalVisited] = useState(loadCoastalVisited);
  const coastalVisitedRef = useRef(coastalVisited);

  // Shared extinguisher state owned by App, drained via callback, polled by HUD.
  const extinguisherRef = useRef({ held: false, ammo: 100, max: 100 });

  useEffect(() => {
    extinguisherRef.current.held =
      scene === "classroom" && activeProp?.type === "fire-extinguisher";
  }, [activeProp, scene]);

  const consumeExtinguisherAmmo = useCallback((amount) => {
    const state = extinguisherRef.current;
    if (state.ammo <= 0) return false;
    state.ammo = Math.max(0, state.ammo - amount);
    return true;
  }, []);

  // Proximity check for fires, props, cover, and contextual action prompts
  const checkProximityToHazards = useCallback(() => {
    const next = resolveActionPrompt({
      phase,
      scene,
      playerPos: playerRef.current?.position ?? null,
      activeHazards: hazardsRegistry.getAllActiveHazards(),
      emergencyProps: EMERGENCY_PROPS,
      activeProp,
      extinguisherAmmo: extinguisherRef.current.ammo,
      disasterState,
      isCovered,
      nearDeskPos,
      remotePlayers,
    });

    // Return previous state unchanged when nothing changed so App does not re-render.
    setHazardState((prev) => {
      if (
        prev.activeHazard === next.activeHazard &&
        sameActionPrompt(prev.actionPrompt, next.actionPrompt)
      ) {
        return prev;
      }
      return {
        ...prev,
        activeHazard: next.activeHazard,
        actionPrompt: next.actionPrompt,
      };
    });
  }, [phase, scene, activeProp, disasterState, isCovered, nearDeskPos, remotePlayers]);

  // Press 'E' during active gameplay to trigger earthquake for testing Phase 2
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.code === "KeyE" && phase === "playing" && !paused && disasterState === "none") {
        setDisasterState("earthquake");
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [phase, paused, disasterState]);

  const disasterAlert = useMemo(
    () => normalizeDisasterAlert(disasterState),
    [disasterState]
  );

  // Sync server disaster broadcasts (disasterStart / disasterEnd / FIRE_START / FIRE_OUT)
  // into the EmergencyAlert state while keeping local KeyE/trigger-zone fallback intact.
  useEffect(() => {
    const unsubscribe = multiplayerClient.onDisasterEvent((event) => {
      if (!event) return;
      if (event.messageType === "disasterStart" && event.type) {
        setDisasterState(event);
      } else if (event.messageType === "disasterEnd") {
        setDisasterState("none");
      } else if (event.type === "FIRE_START") {
        if (event.fireId) extinguishedFireIdsRef.current.delete(event.fireId);
        setDisasterState((prev) => (prev === "none" ? event : prev));
      } else if (
        (event.type === "FIRE_OUT" || event.type === "FIRE_CLEARED") &&
        hazardsRegistry.getAllActiveHazards().length === 0
      ) {
        setDisasterState("none");
      }
    });
    return unsubscribe;
  }, []);

  // Join the Colyseus room once a session is confirmed. The game stays fully
  // playable in local mode if the multiplayer server is unavailable.
  useEffect(() => {
    if (phase !== "playing" || !sessionId) return undefined;

    let cancelled = false;
    (async () => {
      const initialized = await multiplayerClient.initialize();
      if (cancelled) return;
      if (!initialized) {
        setMultiplayerStatus("local");
        return;
      }

      const room = await multiplayerClient.joinRoom(sessionId, {
        name: getPlayerName(),
        spawnX: PLAYER_SPAWN[0],
        spawnZ: PLAYER_SPAWN[2],
      });
      if (cancelled) return;

      if (room) {
        // In @colyseus/sdk 0.18 the client's own id is `room.sessionId`.
        // The server keys state.players by this same client.sessionId.
        myPlayerId.current = room.sessionId;
        setMultiplayerStatus("connected");
        debug("multiplayer", "Joined room", { roomId: room.roomId ?? room.id });
      } else {
        setMultiplayerStatus("local");
      }
    })();

    return () => {
      cancelled = true;
      multiplayerClient.leave();
      setMultiplayerStatus("idle");
      setRemotePlayers({});
    };
  }, [phase, sessionId]);

  // Set up multiplayer state change listener
  const handleMultiplayerState = useCallback((state) => {
    if (!state || !state.players) {
      if (DEV_MODE) debugThrottled("multiplayer", "missing-state", 10000, "State update without players");
      return;
    }

    const myId = myPlayerId.current;
    // State patches arrive many times per second. Only a coarse count is
    // logged, and only in development; per-player coordinates are never logged
    // here (see debugMovement for the throttled local-movement trace).
    if (DEV_MODE) {
      debugThrottled("multiplayer", "state", 5000, "State patch", {
        players: state.players.size,
      });
    }

    const remotePlayersList = {};
    // MapSchema is iterable but not plain object - convert it
    for (const [id, player] of state.players) {
      if (id === myId) continue; // Skip myself
      remotePlayersList[id] = {
        id,
        name: player.name || `Player-${String(id).slice(0, 8)}`,
        position: {
          x: player.x,
          y: player.y,
          z: player.z
        },
        rotY: player.rotY,
        active: player.active
      };
    }
    setRemotePlayers(remotePlayersList);
  }, []);

  // Attach state listener to multiplayer client
  useEffect(() => {
    if (multiplayerClient) {
      multiplayerClient.onStateChange = handleMultiplayerState;
    }
    return () => {
      multiplayerClient.onStateChange = null;
    };
  }, [handleMultiplayerState]);

  // Persistence plumbing. Refs guard one-shot startup/flush work; the session
  // id itself lives in state so effects can react to restore/start.
  const restoredRef = useRef(false);
  const startingRef = useRef(false);
  const pendingZonesRef = useRef(new Set());
  const flushingRef = useRef(false);

  const summary = useMemo(() => getMissionSummary(visitedZones), [visitedZones]);
  const coastalSummary = useMemo(
    () => summarizeMission(COASTAL_ZONES, coastalVisited),
    [coastalVisited]
  );

  useEffect(() => {
    coastalVisitedRef.current = coastalVisited;
    try {
      window.sessionStorage.setItem(COASTAL_STORAGE_KEY, JSON.stringify(coastalVisited));
    } catch {
      // ignore storage errors
    }
  }, [coastalVisited]);

  // Dev debug hook
  useEffect(() => {
    if (typeof window === "undefined" || !import.meta.env?.DEV) return undefined;
    const api = {
      setPlayerPosition: (x = 0, y = 0, z = 0) => {
        const p = playerRef.current;
        if (!p) return null;
        p.position.set(x, y, z);
        return { x: p.position.x, y: p.position.y, z: p.position.z };
      },
      getPlayerPosition: () => {
        const p = playerRef.current;
        if (!p) return null;
        return { x: p.position.x, y: p.position.y, z: p.position.z };
      },
      getScene: () => scene,
    };
    window.__survivexDebug = api;
    return () => {
      if (window.__survivexDebug === api) delete window.__survivexDebug;
    };
  }, [scene]);

  // Give a brand-new player their guest identity immediately, so the same name
  // is reused even if they refresh before ever starting the mission.
  useEffect(() => {
    getPlayerName();
  }, []);

  // Dismiss the zone toast after a few seconds.
  useEffect(() => {
    if (!notification) return undefined;
    const timer = setTimeout(() => setNotification(null), 3600);
    return () => clearTimeout(timer);
  }, [notification]);

  // Merge server state into local state. The server can only ever add zones
  // the player already found, so the local list stays a superset while offline.
  const applyServerProgress = useCallback((data) => {
    if (!data) return;
    setVisitedZones((current) => mergeVisitedZones(current, data.visitedZones));
  }, []);

  const handleCoverChange = useCallback(
    (covered) => {
      setIsCovered(covered);
      if (covered && disasterState === "earthquake") {
        setTookCoverDuringQuake(true);
      }
    },
    [disasterState]
  );

  const extinguishedFireIdsRef = useRef(new Set());

  const handleFireTriggerZoneEnter = useCallback(() => {
    setDisasterState((prev) => (prev === "none" ? "fire" : prev));
  }, []);

  const handleFireExtinguished = useCallback((fireId) => {
    if (fireId) {
      if (extinguishedFireIdsRef.current.has(fireId)) return;
      extinguishedFireIdsRef.current.add(fireId);
    }
    setFiresExtinguished((count) => count + 1);
    if (hazardsRegistry.getAllActiveHazards().length === 0) {
      setDisasterState((prev) => (prev === "fire" ? "none" : prev));
    }
  }, []);

  // The id is passed in explicitly so async restore/start flows can complete
  // against the session they just confirmed, before React commits the state.
  const markMissionComplete = useCallback(async (id) => {
    setCompletedAtMs((prev) => prev ?? Date.now());
    if (!id) return;
    await completeSession(id, access);
  }, [sessionAccess]);

  const persistZone = useCallback(
    async (zoneId, id = sessionId, access = sessionAccess()) => {
      if (!id) {
        pendingZonesRef.current.add(zoneId);
        return;
      }

      const res = await updateSessionProgress(id, zoneId, access);
      if (!res.ok) {
        // Backend temporarily unavailable: remember the zone and retry later.
        pendingZonesRef.current.add(zoneId);
        return;
      }

      const data = res.data?.data;
      if (data?.sessionToken) sessionTokenRef.current = data.sessionToken;
      applyServerProgress(data);
      if (data?.completed) await markMissionComplete(id, access);
    },
    [applyServerProgress, markMissionComplete, sessionAccess, sessionId]
  );

  // Send any discoveries that failed while the backend was offline.
  const flushPendingZones = useCallback(
    async (id = sessionId, access = sessionAccess()) => {
      if (!id || pendingZonesRef.current.size === 0) return;
      if (flushingRef.current) return;

      flushingRef.current = true;
      try {
        const zones = [...pendingZonesRef.current];
        pendingZonesRef.current.clear();
        for (const zoneId of zones) {
          await persistZone(zoneId, id, access);
        }
      } finally {
        flushingRef.current = false;
      }
    },
    [persistZone, sessionAccess, sessionId]
  );

  // Restore the session this browser used last time. GET is deliberately the
  // source of truth: if the session was deleted or no longer belongs to this
  // guest, the API answers 404 and we ask the player to start again instead of
  // trusting a stale localStorage value.
  const restoreSession = useCallback(
    async (missionCode) => {
      const stored = readStoredSession();
      if (!stored || stored.missionCode !== missionCode) {
        setPhase("idle");
        return;
      }

      if (!storedSessionMatchesIdentity(stored)) {
        clearStoredSession();
        sessionTokenRef.current = null;
        legacyOwnerIdRef.current = null;
        setPhase("idle");
        return;
      }

      const access = sessionAccess(stored);
      const res = await getSessionProgress(stored.sessionId, access);

      if (res.ok && res.data?.success) {
        const data = res.data.data;
        sessionTokenRef.current = data.sessionToken || null;
        legacyOwnerIdRef.current = null;

        // Upgrade legacy guest records as soon as the server issues a token.
        writeStoredSession(
          data.sessionId,
          stored.missionCode,
          { ownerId: stored.ownerId, authenticated: stored.authenticated },
          data.sessionToken
        );

        setSessionId(data.sessionId);
        applyServerProgress(data);
        setSessionError(null);
        setSessionStartMs(
          data.startedAt ? new Date(data.startedAt).getTime() : Date.now()
        );
        if (data.completedAt) {
          setCompletedAtMs(new Date(data.completedAt).getTime());
        }
        setPhase("playing");

        if ((data.progress ?? 0) >= 100 && data.status !== "COMPLETED") {
          await markMissionComplete(
            data.sessionId,
            data.sessionToken ? { sessionToken: data.sessionToken } : access
          );
        }
        return;
      }

      if ([401, 403, 404].includes(res.status)) {
        clearStoredSession();
        setSessionError({ type: "expired", message: ERROR_MESSAGES.expired });
      } else {
        setSessionError({ type: "offline", message: ERROR_MESSAGES.offline });
      }
      setPhase("idle");
    },
    [applyServerProgress, markMissionComplete, sessionAccess]
  );

  // Runs once, as soon as the mission code is known (backend data or fallback).
  useEffect(() => {
    if (restoredRef.current || missionState === "loading") return;
    restoredRef.current = true;
    restoreSession(mission.code || DEFAULT_MISSION.code);
  }, [missionState, mission.code, restoreSession]);

  // Called by the Start Mission button. POST /api/sessions answers with the
  // player's existing ACTIVE session for this mission when there is one, so a
  // repeat click resumes instead of creating a duplicate.
  const startMission = useCallback(async () => {
    if (startingRef.current) return;

    const missionCode = mission.code || DEFAULT_MISSION.code;
    startingRef.current = true;
    setSessionError(null);
    setPhase("starting");

    try {
      const identity = currentAuthIdentity();
      const res = await createSession({
        username: getPlayerName(),
        missionCode,
        token: identity?.token,
      });

      const data = res.ok ? res.data?.data : null;
      if (!data?.sessionId) {
        setSessionError(
          res.status === 0
            ? { type: "offline", message: ERROR_MESSAGES.offline }
            : { type: "failed", message: ERROR_MESSAGES.failed }
        );
        setPhase("idle");
        return;
      }

      // The server is authoritative about identity. If it ignored our token it
      // was expired/revoked, so drop it instead of repeatedly claiming an
      // account that no longer authenticates.
      if (identity && data.authenticated === false) clearSession();

      sessionTokenRef.current = data.sessionToken || null;
      legacyOwnerIdRef.current = null;

      setSessionId(data.sessionId);
      writeStoredSession(
        data.sessionId,
        missionCode,
        {
          ownerId: identity?.player?.id ?? null,
          authenticated: Boolean(data.authenticated),
        },
        data.sessionToken
      );
      applyServerProgress(data);
      setSessionStartMs(
        data.startedAt ? new Date(data.startedAt).getTime() : Date.now()
      );
      setCompletedAtMs(
        data.completedAt ? new Date(data.completedAt).getTime() : null
      );
      setPhase("playing");

      await flushPendingZones(data.sessionId);

      if ((data.progress ?? 0) >= 100 && data.status !== "COMPLETED") {
        await markMissionComplete(data.sessionId);
      }
    } finally {
      startingRef.current = false;
    }
  }, [mission.code, applyServerProgress, flushPendingZones, markMissionComplete]);

  const startCoastalMission = useCallback(() => {
    setScene("coastal");
    setPhase("playing");
    setPaused(false);
    setNotification(null);
    setDismissedCompletionFor(null);
    setSessionStartMs(Date.now());
    setCompletedAtMs(null);
  }, []);

  const returnToClassroom = useCallback(() => {
    setScene("classroom");
    setPhase("idle");
    setPaused(false);
    setNotification(null);
    setDismissedCompletionFor(null);
  }, []);

  // Retry zones that failed to save during a short outage. Sessions are never
  // created from a timer: that only happens on an explicit Start Mission click.
  useEffect(() => {
    const timer = setInterval(() => {
      if (sessionId && pendingZonesRef.current.size > 0) {
        flushPendingZones(sessionId);
      }
    }, PENDING_RETRY_MS);

    return () => clearInterval(timer);
  }, [flushPendingZones, sessionId]);

  // Called once each time the player enters a zone (ZoneDetector handles the
  // per-frame "am I still inside?" part). The visited list makes it idempotent:
  // re-entering a known zone changes nothing.
  const handleZoneDiscover = useCallback(
    (zone) => {
      if (!zone?.id) return;
      if (scene === "coastal") {
        if (phase !== "playing") return;
        if (coastalVisitedRef.current.includes(zone.id)) return;
        const next = COASTAL_ZONE_IDS.filter(
          (id) => coastalVisitedRef.current.includes(id) || id === zone.id
        );
        setCoastalVisited(next);
        if (next.length >= COASTAL_ZONE_IDS.length) {
          setCompletedAtMs((prev) => prev ?? Date.now());
        }
        setNotification({ id: zone.id, name: zone.name, token: Date.now() });
        return;
      }
      // classroom
      if (phase !== "playing") return;
      if (visitedZones.includes(zone.id)) {
        if (pendingZonesRef.current.size > 0) flushPendingZones();
        return;
      }
      setVisitedZones((current) => mergeVisitedZones(current, [zone.id]));
      setNotification({ id: zone.id, name: zone.name, token: Date.now() });
      persistZone(zone.id);
    },
    [phase, visitedZones, persistZone, flushPendingZones, scene]
  );

  const checkBackendHealth = useCallback(async (isMounted = () => true) => {
    setBackendStatus((prev) => ({ ...prev, loading: true }));
    try {
      const [healthRes, missionsRes] = await Promise.all([
        getHealth(),
        getMissions(),
      ]);
      if (!isMounted()) return;

      if (healthRes.data?.data || healthRes.data?.error) {
        const payload =
          healthRes.data?.data ?? healthRes.data?.error?.details ?? {};
        const dbStatus = payload.database?.status;
        const healthy = healthRes.ok && healthRes.data?.success;
        setBackendStatus({
          loading: false,
          connected: true,
          dbStatus,
          message: healthy
            ? "API connected"
            : healthRes.data?.error?.message || payload.status || "API degraded",
        });
        setSessionError((curr) => (curr?.type === "offline" ? null : curr));
      } else {
        setBackendStatus({
          loading: false,
          connected: false,
          message: "API unreachable",
        });
      }

      if (
        missionsRes.ok &&
        missionsRes.data?.success &&
        Array.isArray(missionsRes.data.data) &&
        missionsRes.data.data.length > 0
      ) {
        setMission(missionsRes.data.data[0]);
        setMissionSource("backend");
        setMissionState("backend");
      } else {
        // The briefing below the card comes from DEFAULT_MISSION; the code it
        // carries (001) still exists on the backend, so the mission can start.
        setMissionState("fallback");
      }
    } catch (err) {
      if (!isMounted()) return;
      setBackendStatus({
        loading: false,
        connected: false,
        message: err.message,
      });
      setMissionState((current) =>
        current === "loading" ? "fallback" : current
      );
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    // Defer via promise microtask so synchronous setState lint rule stays happy
    Promise.resolve().then(() => checkBackendHealth(() => mounted));
    return () => {
      mounted = false;
    };
  }, [checkBackendHealth]);

  const activeSummary = scene === "coastal" ? coastalSummary : summary;
  const activeCode =
    scene === "coastal" ? COASTAL_MISSION.code : mission.code || "001";
  const activeTitle =
    scene === "coastal" ? COASTAL_MISSION.title : mission.title;
  const isPlaying = phase === "playing" && !paused && !settingsOpen;
  const completionVisible =
    activeSummary.isComplete &&
    dismissedCompletionFor !== scene &&
    !resultsOpen &&
    !learningTopicId &&
    !paused &&
    !settingsOpen;

  // Escape closes the topmost modal if one is open; otherwise toggles pause
  // while a mission is active.
  useEffect(() => {
    const handleEsc = (e) => {
      if (e.code !== "Escape" && e.key !== "Escape") return;
      if (settingsOpen) {
        setSettingsOpen(false);
        return;
      }
      if (learningTopicId) {
        setLearningTopicId(null);
        return;
      }
      if (resultsOpen) {
        setResultsOpen(false);
        return;
      }
      if (completionVisible) {
        setDismissedCompletionFor(scene);
        return;
      }
      if (phase === "playing") {
        setPaused((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [phase, scene, settingsOpen, learningTopicId, resultsOpen, completionVisible]);

  // Frame-loop work lives in WorldUpdater (inside the Canvas), where useFrame
  // has an R3F context. Calling it here in App would throw.

  return (
    <main className="game">
      <Canvas
        shadows
        dpr={[1, 1.5]}
        camera={{
          position:
            scene === "coastal"
              ? [0, 8, 10.5]
              : [PLAYER_SPAWN[0], 8, PLAYER_SPAWN[2] + 10.5],
          fov: 50,
          near: 0.1,
          far: 3000,
        }}
      >
        <color attach="background" args={["#A9C9DC"]} />

        {scene === "classroom" ? (
          <>
            <Classroom
              activeProp={activeProp}
              playerRef={playerRef}
              phase={isPlaying ? "playing" : phase}
              paused={paused || settingsOpen}
              onFireTriggerZoneEnter={handleFireTriggerZoneEnter}
              onFireExtinguished={handleFireExtinguished}
            />
            <Player
              bodyRef={playerRef}
              active={isPlaying}
              activeProp={activeProp}
              setActiveProp={setActiveProp}
              onCoverChange={handleCoverChange}
              onNearDeskChange={setNearDeskPos}
              onPositionUpdate={(pos) =>
                multiplayerClient.sendMove(pos.x, pos.y, pos.z, pos.rotY)
              }
            />
            {Object.entries(remotePlayers).map(([id, player]) => (
              <RemotePlayer
                key={id}
                id={id}
                name={player.name}
                position={player.position}
                rotY={player.rotY}
              />
            ))}
          </>
        ) : (
          <>
            <CoastalWorld showBounds={false} debugStats={import.meta.env?.DEV} />
            <CoastalPlayer
              bodyRef={playerRef}
              active={isPlaying}
              onPositionUpdate={(pos) =>
                multiplayerClient.sendMove(pos.x, pos.y, pos.z, pos.rotY)
              }
              onInteract={(interactable) => {
                if (DEV_MODE) debugThrottled("coastal", "interact", 2000, "Interaction", {
                  id: interactable.id,
                  type: interactable.type,
                  label: interactable.label,
                });
              }}
            />
          </>
        )}

        {scene === "classroom" ? (
          <FollowCamera
            targetRef={playerRef}
            disasterState={disasterState}
            reduceMotion={gameSettings.reduceMotion}
          />
        ) : (
          <FollowCamera
            targetRef={playerRef}
            disasterState={disasterState}
            reduceMotion={gameSettings.reduceMotion}
            offset={[COASTAL_CAMERA_OFFSET[0], COASTAL_CAMERA_OFFSET[1], COASTAL_CAMERA_OFFSET[2]]}
            lookAtHeight={COASTAL_LOOK_AT_HEIGHT}
          />
        )}

        <ZoneDetector
          targetRef={playerRef}
          enabled={isPlaying}
          onDiscover={handleZoneDiscover}
          zones={scene === "coastal" ? COASTAL_ZONES : undefined}
        />

        {scene === "classroom" && isPlaying && hazardState.actionPrompt && (
          <ActionPrompt
            visible
            text={hazardState.actionPrompt.text}
            position={hazardState.actionPrompt.position}
            color={hazardState.actionPrompt.color}
            keyLabel={hazardState.actionPrompt.keyLabel}
            variant={hazardState.actionPrompt.variant}
          />
        )}
        {scene === "classroom" && (
          <WorldUpdater
            activeProp={activeProp}
            hazardState={hazardState}
            checkProximityToHazards={checkProximityToHazards}
            consumeExtinguisherAmmo={consumeExtinguisherAmmo}
            onFireExtinguished={handleFireExtinguished}
          />
        )}
      </Canvas>

      <header className="game-header">
        <div className="brand">
          <span className="brand-mark">S</span>
          <div>
            <h1>SurviveX</h1>
            <p>PLAY. PREPARE. SURVIVE.</p>
          </div>
        </div>

        <div className="game-header-actions">
          <button
            type="button"
            className="header-action-btn"
            onClick={() => setSettingsOpen(true)}
          >
            Settings
          </button>
          {phase === "playing" && (
            <button
              type="button"
              className="header-action-btn"
              onClick={() => setPaused(true)}
            >
              Pause (Esc)
            </button>
          )}
          <div className="status">
            <span className="status-dot" />
            {(mission.mode || "TRAINING").toUpperCase()} MODE
          </div>
          <div
            className="status"
            title={backendStatus.message || ''}
            style={{
              opacity: backendStatus.loading ? 0.7 : 1,
              borderColor: backendStatus.loading
                ? '#999'
                : !backendStatus.connected
                  ? '#ef4444'
                  : backendStatus.dbStatus === 'connected'
                    ? '#22c55e'
                    : '#f59e0b',
            }}
          >
            <span
              className="status-dot"
              style={{
                background: backendStatus.loading
                  ? '#999'
                  : !backendStatus.connected
                    ? '#ef4444'
                    : backendStatus.dbStatus === 'connected'
                      ? '#22c55e'
                      : '#f59e0b',
                boxShadow: 'none',
              }}
            />
            {backendStatus.loading
              ? 'CONNECTING...'
              : !backendStatus.connected
                ? 'BACKEND OFFLINE'
                : backendStatus.dbStatus === 'connected'
                  ? 'BACKEND'
                  : 'API (DB OFF)'}
          </div>
        </div>
      </header>

      {(() => {
        const elapsedSeconds =
          sessionStartMs && completedAtMs
            ? Math.max(0, Math.round((completedAtMs - sessionStartMs) / 1000))
            : null;
        const defaultTopic = getTopicForContext({
          scene,
          disasterState,
          hasNearbyFire:
            scene === "classroom" && Boolean(hazardState.activeHazard?.active),
          holdingExtinguisher:
            scene === "classroom" && activeProp?.type === "fire-extinguisher",
        });
        const scoreReport = computeSurvivalScore({
          zonesExplored: activeSummary.explored.length,
          totalZones: activeSummary.totalCount,
          elapsedSeconds,
          firesExtinguished,
          scene,
          disasterTriggered: disasterState !== "none",
          tookCoverDuringQuake,
        });

        return (
          <Hud
            disasterState={disasterState}
            disasterAlert={disasterAlert}
            phase={phase}
            scene={scene}
            extinguisherRef={extinguisherRef}
            playerRef={playerRef}
            isCovered={scene === "classroom" && phase === "playing" && isCovered}
            hasNearbyFire={
              scene === "classroom" && Boolean(hazardState.activeHazard?.active)
            }
            holdingExtinguisher={
              scene === "classroom" &&
              activeProp?.type === "fire-extinguisher"
            }
            activeProp={activeProp}
            multiplayerStatus={
              phase === "playing" && sessionId
                ? multiplayerStatus === "idle"
                  ? "connecting"
                  : multiplayerStatus
                : "idle"
            }
            remotePlayers={remotePlayers}
            missionPanel={{
              mission,
              missionSource,
              missionState,
              backendStatus,
              sessionError,
              summary,
              coastalSummary,
              sessionStartMs,
              onStartMission: startMission,
              onRetryConnection: () => checkBackendHealth(),
              onDismissSessionError: () => setSessionError(null),
              onStartCoastalMission: startCoastalMission,
              onReturnToClassroom: returnToClassroom,
              onOpenResults: () => setResultsOpen(true),
              onOpenGuide: () => setLearningTopicId(defaultTopic.id),
            }}
            completionModal={{
              visible: completionVisible,
              missionCode: activeCode,
              missionTitle: activeTitle,
              summary: activeSummary,
              elapsedSeconds,
              scoreReport,
              onStartCoastalMission: startCoastalMission,
              onReturnToClassroom: returnToClassroom,
              onOpenResults: () => setResultsOpen(true),
              onDismiss: () => setDismissedCompletionFor(scene),
            }}
            resultsModal={{
              visible: resultsOpen,
              missionCode: activeCode,
              missionTitle: activeTitle,
              summary: activeSummary,
              elapsedSeconds,
              scoreReport,
              sessionId,
              onClose: () => setResultsOpen(false),
            }}
            learningGuide={{
              visible: Boolean(learningTopicId),
              topicId: learningTopicId,
              onOpen: (topicId) => setLearningTopicId(topicId || defaultTopic.id),
              onClose: () => setLearningTopicId(null),
            }}
            showLearningTips={gameSettings.showLearningTips}
            reduceMotion={gameSettings.reduceMotion}
            pauseMenu={{
              visible: paused && phase === "playing" && !settingsOpen,
              multiplayerConnected: multiplayerStatus === "connected",
              isAuthenticated: Boolean(currentAuthIdentity()),
              onResume: () => setPaused(false),
              onOpenSettings: () => setSettingsOpen(true),
              onOpenGuide: () => {
                setPaused(false);
                setLearningTopicId(defaultTopic.id);
              },
              onReturnToClassroom: returnToClassroom,
              onExitToMenu: () => {
                setPaused(false);
                if (onExitWorld) {
                  onExitWorld();
                } else {
                  window.location.assign("/");
                }
              },
            }}
            settingsModal={{
              visible: settingsOpen,
              settings: gameSettings,
              onChange: handleSettingsChange,
              onReset: handleSettingsReset,
              onClose: () => setSettingsOpen(false),
            }}
          />
        );
      })()}

      <div className="scene-label">
        <span className="scene-label-dot" />
        {scene === "coastal" ? "COASTAL DISTRICT · ZONE B" : "CLASSROOM · ZONE A"}
      </div>

      {gameSettings.showZoneToasts && notification && (
        <div className="zone-toast" role="status" key={notification.token}>
          <span className="zone-toast-eyebrow">ZONE DISCOVERED</span>
          <strong>{notification.name}</strong>
        </div>
      )}
    </main>
  );
}
