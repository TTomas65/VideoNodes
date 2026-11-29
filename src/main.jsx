import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { addEdge, Background, MiniMap, ReactFlow, ReactFlowProvider, SelectionMode, useEdgesState, useNodesState, useReactFlow } from '@xyflow/react';
import { Activity, AlignHorizontalDistributeCenter, ArrowDownToLine, ArrowUpFromLine, Check, ChevronDown, ChevronRight, CircleHelp, Command, CornerDownRight, FileVideo, Focus, Folder, Grid3X3, Group, History, Layers3, LayoutGrid, LayoutTemplate, Maximize2, Minimize2, Minus, PanelLeft, PanelRight, PanelsTopLeft, Play, Plus, Save, Search, Settings2, Terminal, Trash2, X } from 'lucide-react';
import '@fontsource-variable/inter';
import '@fontsource-variable/inter/wght-italic.css';
import '@xyflow/react/dist/style.css';
import './styles.css';
import brandIcon from '../ikons/ikon02.png';
import { descriptions, edgeTypes, GraphContext, NodeIcon, nodeTypes } from './nodes';
import { canConnect, cardMaxWidth, cardWidths, defaults, edgeType, formats, label, makeExample, makeNode, maxProjectMediaData, minCardWidths, projectMediaSize, readProject, renderSignalEdges, renderSignature, renderSources, resolutions, sameRenderSignature, scenePort, serialize } from './project';
import { captionPhases, phaseFor } from './caption-motion';
import { usableBackground } from './background';
import { getInitialProject, saveProject } from './project-storage';
import { captureWorkspace } from './backups';
import { BackupGallery } from './backup-gallery';
import { makeTimeline, renderSceneProgress } from './timeline';
import { transitionEffects } from './transitions';
import { arrangeCards, canvasDot, canvasGrid, cardHeights } from './graph-layout';
import { CardGroupDialog, CardGroupOverlay } from './card-group-overlay';
import { defaultGroupColor, defaultGroupOpacity, nextGroupName, withoutGroupMembers } from './card-groups';

const time = () => new Intl.DateTimeFormat('hu', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Europe/Budapest' }).format(new Date());
const fileStem = (title) => title.trim().replace(/[^\p{L}\p{N} _-]+/gu, '-').replace(/\s+/g, '-') || 'present-fflow';
const log = (message, kind = 'info', area = 'Projekt') => ({ id: crypto.randomUUID(), at: time(), message, kind, area });
const nodeKinds = Object.keys(label);
const starterFit = { padding: { top: '8%', right: '5%', bottom: '4%', left: '4%' }, maxZoom: 1 };
const version = '0.25';
const sceneSignature = (id, nodes, edges) => {
  const render = nodes.find((node) => node.id === id && node.type === 'render');
  if (!render) return null;
  return renderSignature(render.data, renderSources(id, nodes, edges));
};

function saveFile(url, filename) {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
}

function IconButton({ icon: Icon, title, size = 16, className = '', ...props }) {
  return <button type="button" className={className ? `icon-button ${className}` : 'icon-button'} aria-label={title} title={title} {...props}><Icon size={size} /></button>;
}

function App({ project }) {
  const [nodes, setNodes, changeNodes] = useNodesState(project.nodes.map((node, index) => ({ ...node, selected: index === 0 })));
  const [edges, setEdges, changeEdges] = useEdgesState(project.edges);
  const [groups, setGroups] = useState(project.groups);
  const [groupMode, setGroupMode] = useState(false);
  const [finishGroupSelection, setFinishGroupSelection] = useState(false);
  const [groupMenu, setGroupMenu] = useState(null);
  const [name, setName] = useState(project.name);
  const [dirty, setDirty] = useState(!project.saved);
  const [wireStyle, setWireStyle] = useState(project.wireStyle);
  const [sidebar, setSidebar] = useState(() => !matchMedia('(max-width: 760px)').matches);
  const [inspector, setInspector] = useState(() => !matchMedia('(max-width: 1100px)').matches);
  const [consoleOpen, setConsoleOpen] = useState(true);
  const [consoleVisible, setConsoleVisible] = useState(true);
  const [fullView, setFullView] = useState(false);
  const [temporaryPanel, setTemporaryPanel] = useState(null);
  const [consoleTab, setConsoleTab] = useState('Konzol');
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [zoom, setZoom] = useState(project.viewport?.zoom ?? 1);
  const [logs, setLogs] = useState(() => [
    log(project.previousStarterSnapshot ? 'Az indítóminta frissült. A korábbi vászon a Régi mentés alatt érhető el.'
      : project.saved ? 'A mentett projekt betöltve.' : 'A mintaprojekt megnyitva.'),
    log('A munkatér használatra kész.', 'success', 'Rendszer'),
  ]);
  const [rendering, setRendering] = useState(null);
  const [previewSignals, setPreviewSignals] = useState(() => new Map());
  const [outputs, setOutputs] = useState({});
  const [toast, setToast] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [editorNodeId, setEditorNodeId] = useState(null);
  const flow = useReactFlow();
  const canvas = useRef(null);
  const searchInput = useRef(null);
  const viewButton = useRef(null);
  const importInput = useRef(null);
  const help = useRef(null);
  const busy = useRef(false);
  const saving = useRef(false);
  const current = useRef({});
  current.current = { nodes, edges, groups, name, wireStyle };

  const selected = nodes.find((node) => node.selected);
  const selectedEdge = edges.find((edge) => edge.selected);
  const menuGroup = groupMenu && groups.find((group) => group.id === groupMenu.id);
  const result = Object.values(outputs).at(-1);
  const overallProgress = rendering?.progress ?? (result ? 100 : undefined);
  const availableRenderer = nodes.find((node) => node.type === 'render' && edges.some(({ target }) => target === node.id));
  const renderFormat = formats[(selected?.type === 'render' ? selected.data.format : result?.format ?? availableRenderer?.data.format) ?? defaults.render.format];
  const searchResults = nodes.filter((node) => `${label[node.type]} ${node.data.text ?? ''}`.toLocaleLowerCase('hu').includes(query.toLocaleLowerCase('hu').trim()));
  const shownLogs = consoleTab === 'Renderelés' ? logs.filter((entry) => entry.area === 'FFmpeg') : logs;
  const allPanelsOpen = sidebar && inspector && consoleVisible && consoleOpen;
  const showSidebar = fullView ? temporaryPanel === 'sidebar' : sidebar;
  const showInspector = fullView ? temporaryPanel === 'inspector' : inspector;
  const showConsole = fullView ? temporaryPanel === 'console' : consoleVisible;
  const consoleExpanded = fullView || consoleOpen;
  const announce = useCallback((message, kind, area) => setLogs((old) => [...old, log(message, kind, area)].slice(-100)), []);
  const reportPreviewSignals = useCallback((id, signals) => {
    setPreviewSignals((previous) => {
      if (!signals && !previous.has(id)) return previous;
      const next = new Map(previous);
      if (signals) next.set(id, signals);
      else next.delete(id);
      return next;
    });
  }, []);
  const renderSignals = rendering?.signals;
  const activeSignals = useMemo(() => {
    const signals = new Set(renderSignals);
    for (const preview of previewSignals.values()) for (const id of preview) signals.add(id);
    return signals;
  }, [previewSignals, renderSignals]);

  useEffect(() => {
    if (!toast) return;
    const timeout = setTimeout(() => setToast(''), 3600);
    return () => clearTimeout(timeout);
  }, [toast]);

  useEffect(() => {
    const invalid = Object.entries(outputs).filter(([id, output]) => !sameRenderSignature(output.signature, sceneSignature(id, nodes, edges)));
    if (invalid.length === 0) return;
    for (const [, output] of invalid) URL.revokeObjectURL(output.url);
    setOutputs((old) => Object.fromEntries(Object.entries(old).filter(([id]) => !invalid.some(([removed]) => removed === id))));
  }, [nodes, edges, outputs]);

  const save = useCallback(async () => {
    if (saving.current) return;
    saving.current = true;
    setIsSaving(true);
    const state = current.current;
    const viewport = flow.getViewport();
    const snapshot = serialize(state.name.trim() || project.name, state.nodes, state.edges, viewport, state.wireStyle, state.groups);
    try {
      const preview = await captureWorkspace(canvas.current);
      const view = flow.getViewport();
      const captured = current.current;
      if (captured.name !== state.name || captured.nodes !== state.nodes || captured.edges !== state.edges || captured.groups !== state.groups || captured.wireStyle !== state.wireStyle
        || view.x !== viewport.x || view.y !== viewport.y || view.zoom !== viewport.zoom) {
        throw new Error('A vászon megváltozott a képernyőkép készítése közben. Indítsd újra a mentést.');
      }
      const { onDisk, remembered } = await saveProject(snapshot, preview, project.previousStarterSnapshot);
      const latest = current.current;
      if (latest.name === state.name && latest.nodes === state.nodes && latest.edges === state.edges && latest.groups === state.groups && latest.wireStyle === state.wireStyle) setDirty(false);
      setToast(onDisk ? 'Projekt mentve a backups mappába.' : 'Projekt mentve ebben a böngészőben.');
      announce('A projekt mentése sikerült.', 'success');
      if (!remembered) announce('A mentés elérhető a projektválasztóban. A böngésző nem tudta eltárolni az indítóprojektet.', 'info');
    } catch (error) {
      setToast(error.message || 'A projekt mentése sikertelen.');
      announce(`Mentési hiba · ${error.message || 'Ismeretlen hiba'}`, 'error');
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  }, [announce, flow, project.name, project.previousStarterSnapshot]);

  useEffect(() => {
    function keydown(event) {
      if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('dialog[open]')) {
        setTemporaryPanel(null);
        setGroupMode(false);
      }
      if (!event.ctrlKey && !event.metaKey) return;
      if (event.key.toLowerCase() === 's') { event.preventDefault(); save(); }
      if (event.key.toLowerCase() === 'k') { event.preventDefault(); searchInput.current?.focus(); }
    }
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [save]);

  const createGroup = useCallback((cards) => {
    const members = cards.filter((card) => card.selected).map(({ id }) => id);
    if (members.length < 2) return false;
    const memberIds = new Set(members);
    const id = crypto.randomUUID();
    setGroups((previous) => [...withoutGroupMembers(previous, memberIds),
      { id, name: nextGroupName(previous), members, color: defaultGroupColor, opacity: defaultGroupOpacity }]);
    setNodes((previous) => previous.map((card) => card.selected ? { ...card, selected: false } : card));
    setEdges((previous) => previous.map((edge) => edge.selected ? { ...edge, selected: false } : edge));
    setGroupMode(false);
    setDirty(true);
    return true;
  }, [setNodes, setEdges]);

  useEffect(() => {
    if (!finishGroupSelection) return;
    setFinishGroupSelection(false);
    if (groupMode) createGroup(nodes);
  }, [createGroup, finishGroupSelection, groupMode, nodes]);

  function changeView(next) {
    setTemporaryPanel(null);
    setFullView(next);
    requestAnimationFrame(() => viewButton.current?.focus());
  }

  function togglePanels() {
    const visible = !allPanelsOpen;
    setSidebar(visible);
    setInspector(visible);
    setConsoleVisible(visible);
    setConsoleOpen(visible);
  }

  function toggleTemporaryPanel(panel) {
    setTemporaryPanel((current) => current === panel ? null : panel);
  }

  function arrangeWorkspace() {
    const arranged = arrangeCards(nodes, edges, groups);
    if (arranged !== nodes) {
      setNodes(arranged);
      setDirty(true);
      announce(groups.length ? 'A csoportok és a kártyák elrendezve.' : 'A kártyák a pontrácshoz igazítva.', 'success');
    }
    flow.fitView({ padding: 0.13, maxZoom: 1, duration: 260 });
  }

  function toggleWireStyle() {
    const next = wireStyle === 'orthogonal' ? 'bezier' : 'orthogonal';
    setWireStyle(next);
    setDirty(true);
    announce(next === 'orthogonal' ? 'Derékszögű összekötések.' : 'Ívelt összekötések.', 'success');
  }

  function toggleGroupSelection() {
    if (groupMode) setGroupMode(false);
    else if (!createGroup(nodes)) setGroupMode(true);
  }

  function moveGroup(positions, dx, dy) {
    setNodes((previous) => previous.map((card) => {
      const start = positions.get(card.id);
      return start ? { ...card, position: { x: start.x + dx, y: start.y + dy } } : card;
    }));
    setDirty(true);
  }

  function updateGroup(id, settings) {
    setGroups((previous) => previous.map((group) => group.id === id ? { ...group, ...settings } : group));
    setDirty(true);
  }

  function dissolveGroup(id) {
    setGroupMenu(null);
    setGroups((previous) => previous.filter((group) => group.id !== id));
    setDirty(true);
  }

  function handleNodesChange(changes) {
    const removed = new Set(changes.filter(({ type }) => type === 'remove').map(({ id }) => id));
    if (removed.size) {
      setGroups((previous) => withoutGroupMembers(previous, removed));
      if (nodes.length - removed.size < 2) setGroupMode(false);
    }
    if (removed.size || changes.some(({ type, dragging, resizing }) => (type === 'position' && dragging === false) || (type === 'dimensions' && resizing === false))) setDirty(true);
    changeNodes(changes);
  }

  function updateNode(id, key, value) {
    const existing = current.current.nodes.find((node) => node.id === id);
    if (!existing || existing.data[key] === value) return;
    setNodes((old) => old.map((node) => node.id === id ? { ...node, data: { ...node.data, [key]: value } } : node));
    setDirty(true);
  }

  function updateImage(id, image) {
    if (image && projectMediaSize(current.current.nodes, id) + image.src.length > maxProjectMediaData) {
      throw new Error('A projekt médiafájljai túllépik a méretkorlátot.');
    }
    updateNode(id, 'image', image);
  }

  function updateAudio(id, audio) {
    if (projectMediaSize(current.current.nodes, id) + audio.file.src.length > maxProjectMediaData) {
      throw new Error('A hangfájl túllépi a projekt médiaméret-korlátját.');
    }
    setNodes((old) => old.map((node) => node.id === id ? { ...node, data: { ...node.data, ...audio } } : node));
    setDirty(true);
  }

  function resizeNode(id, width) {
    const existing = current.current.nodes.find((node) => node.id === id);
    if (!existing) return;
    const nextWidth = Math.min(cardMaxWidth(existing.type), Math.max(minCardWidths[existing.type], width));
    if (existing.width === nextWidth) return;
    setNodes((old) => old.map((node) => node.id === id ? { ...node, width: nextWidth } : node));
    setDirty(true);
  }

  function selectEdge(id) {
    setNodes((old) => old.map((node) => node.selected ? { ...node, selected: false } : node));
    setEdges((old) => old.map((edge) => Boolean(edge.selected) === (edge.id === id) ? edge : { ...edge, selected: edge.id === id }));
  }

  function deleteEdge(id) {
    setEdges((old) => old.filter((edge) => edge.id !== id));
    setDirty(true);
    announce('Kapcsolat törölve.');
  }

  function deleteNode(id) {
    const node = nodes.find((item) => item.id === id);
    if (!node) return;
    setNodes((old) => old.filter((item) => item.id !== id));
    setEdges((old) => old.filter(({ source, target }) => source !== id && target !== id));
    setGroups((previous) => withoutGroupMembers(previous, new Set([id])));
    if (nodes.length <= 2) setGroupMode(false);
    setDirty(true);
    announce(`Kártya törölve · ${label[node.type]}`);
  }

  function addNode(type, dropPosition) {
    if (!Object.hasOwn(label, type)) return;
    if (nodes.length >= 100) { setToast('Egy projektbe legfeljebb 100 kártya kerülhet.'); return; }
    const box = canvas.current.getBoundingClientRect();
    const center = flow.screenToFlowPosition({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
    const width = cardWidths[type];
    const position = dropPosition ?? { x: Math.round(center.x - width / 2), y: Math.round(center.y - 80) };
    if (!dropPosition) {
      const gap = 32;
      const nearby = nodes.filter((node) => position.x < node.position.x + (node.measured?.width ?? node.width) + gap && position.x + width + gap > node.position.x)
        .sort((a, b) => a.position.y - b.position.y);
      for (const node of nearby) {
        const bottom = node.position.y + (node.measured?.height ?? cardHeights[node.type]) + gap;
        if (position.y < bottom && position.y + cardHeights[type] + gap > node.position.y) position.y = bottom;
      }
    }
    const node = { ...makeNode(type, position), selected: true };
    setNodes((old) => [...old.map((item) => ({ ...item, selected: false })), node]);
    setEdges((old) => old.map((edge) => ({ ...edge, selected: false })));
    if (!dropPosition) {
      const zoom = Math.min(Math.max(0.68, flow.getZoom()), (box.width - 32) / width, (box.height - 32) / cardHeights[type]);
      flow.setCenter(position.x + width / 2, position.y + cardHeights[type] / 2, { zoom: Math.max(0.22, zoom), duration: 320 });
    }
    setDirty(true);
    announce(`Kártya hozzáadva · ${label[type]}`);
  }

  function selectNode(node) {
    setNodes((old) => old.map((item) => ({ ...item, selected: item.id === node.id })));
    setEdges((old) => old.map((edge) => ({ ...edge, selected: false })));
    flow.setCenter(node.position.x + (node.measured?.width ?? node.width) / 2, node.position.y + (node.measured?.height ?? cardHeights[node.type]) / 2,
      { zoom: flow.getZoom(), duration: 300 });
    setSearching(false);
    searchInput.current?.blur();
  }

  function openSourceEditor(id) {
    const node = current.current.nodes.find((item) => item.id === id);
    if (!node) return;
    selectNode(node);
    setEditorNodeId(id);
  }

  function closeNodeEditor(id) {
    setEditorNodeId((current) => current === id ? null : current);
  }

  function exportProject() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(serialize(name, nodes, edges, flow.getViewport(), wireStyle, groups), null, 2)], { type: 'application/json' }));
    saveFile(url, `${fileStem(name)}.present-fflow.json`);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    announce('A konfiguráció exportálva.', 'success');
  }

  function loadProject(next, fitOptions) {
    setNodes(next.nodes.map((node, index) => ({ ...node, selected: index === 0 })));
    setEdges(next.edges);
    setGroups(next.groups);
    setGroupMode(false);
    setFinishGroupSelection(false);
    setGroupMenu(null);
    setEditorNodeId(null);
    setWireStyle(next.wireStyle);
    for (const output of Object.values(outputs)) URL.revokeObjectURL(output.url);
    setOutputs({});
    setName(next.name);
    setDirty(true);
    requestAnimationFrame(() => {
      if (next.viewport) flow.setViewport(next.viewport);
      else flow.fitView(fitOptions);
    });
  }

  function openExample() {
    if (dirty && !window.confirm('A mintaprojekt megnyitása lecseréli a vászon mentetlen módosításait. Megnyitod a mintát?')) return;
    loadProject(makeExample(), starterFit);
    announce('A mintaprojekt megnyitva.', 'success');
    setToast('A mintaprojekt megnyitva.');
  }

  function openPreviousStarter() {
    if (dirty && !window.confirm('A régi mentés megnyitása lecseréli a vászon mentetlen módosításait. Megnyitod a régi mentést?')) return;
    loadProject(project.previousStarter, { padding: 0.14, maxZoom: 1 });
    announce('A frissítés előtti vászon megnyitva.', 'success');
    setToast('A régi mentés megnyitva.');
  }

  function loadImportedProject(next, fitOptions = { padding: 0.14, maxZoom: 1 }) {
    if (dirty && !window.confirm('A betöltés lecseréli a jelenlegi vásznat. Betöltöd a projektet?')) return false;
    loadProject(next, fitOptions);
    announce(`Projekt betöltve · ${next.name}`, 'success');
    setToast('Projekt betöltve.');
    return true;
  }

  async function importProject(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      if (file.size > maxProjectMediaData + 1_000_000) throw new Error('A projektfájl túl nagy.');
      loadImportedProject(readProject(JSON.parse(await file.text())));
    } catch (error) {
      const message = error instanceof SyntaxError ? 'A fájl nem olvasható JSON-ként.' : error.message;
      setToast(message);
      announce(message, 'error');
    }
  }

  async function runRender(id = availableRenderer?.id) {
    if (busy.current) return;
    const state = current.current;
    const renderer = state.nodes.find((node) => node.id === id && node.type === 'render');
    const settings = renderer?.data ?? defaults.render;
    const { inputs, background, audio } = renderSources(id, state.nodes, state.edges);
    const timeline = makeTimeline(inputs, settings, background, audio);
    const empty = inputs.findIndex(({ text }) => text && !text.text.trim());
    const missing = timeline.scenes.find(({ background }) => background && !usableBackground(background));
    const problem = !renderer || (!timeline.frameCount && empty === -1) ? 'Köss szöveg-, háttér- vagy hangkártyát az FFmpeg renderkártyához.'
      : empty !== -1 && (timeline.scenes.some(({ text }) => text) || !background) ? `A ${scenePort(empty).label} bemenetre kötött kártya szövege üres.`
      : missing && inputs[missing.port].background ? `Tölts fel egy képet a ${scenePort(missing.port).label} saját Háttér kártyájára.`
      : missing ? 'Tölts fel egy képet a renderkártyához csatlakoztatott Háttér kártyára.' : '';
    if (problem) { announce(problem, 'error', 'FFmpeg'); setToast(problem); return; }
    busy.current = true;
    const signature = sceneSignature(id, state.nodes, state.edges);
    const signals = renderSignalEdges(id, timeline.scenes, state.edges, timeline.audio);
    const { container, codec } = formats[settings.format];
    function report({ progress, phase, prepared = 0, encoded = 0 }) {
      setRendering({ id, progress, phase, signals, scenes: renderSceneProgress(timeline, prepared, encoded) });
    }
    report({ progress: 0, phase: 'FFmpeg betöltése' });
    announce(`Renderelés elindult · ${container} / ${codec} · ${settings.resolution.replace('x', ' × ')} · ${settings.fps} fps · CRF ${settings.crf}`, 'info', 'FFmpeg');
    try {
      const { renderVideo } = await import('./render');
      const blob = await renderVideo(timeline, settings, report);
      if (!sameRenderSignature(signature, sceneSignature(id, current.current.nodes, current.current.edges))) {
        announce('A jelenet megváltozott a renderelés alatt. Indíts új renderelést.', 'info', 'FFmpeg');
        setToast('A jelenet megváltozott. Indíts új renderelést.');
        return;
      }
      const url = URL.createObjectURL(blob);
      const scenes = renderSceneProgress(timeline, timeline.frameCount, timeline.frameCount);
      const output = { url, signature, format: settings.format, name: `${fileStem(state.name)}.${settings.format}`, duration: timeline.duration, scenes };
      const previous = outputs[id];
      setOutputs((old) => ({ ...old, [id]: output }));
      if (previous) URL.revokeObjectURL(previous.url);
      announce(`A videó elkészült · ${container} · ${(blob.size / 1024 / 1024).toFixed(2).replace('.', ',')} MB`, 'success', 'FFmpeg');
      setToast('A videó elkészült.');
    } catch (error) {
      announce(`Renderelési hiba · ${error?.message ?? String(error)}`, 'error', 'FFmpeg');
      setToast('A renderelés sikertelen. A részletek a konzolban láthatók.');
    } finally {
      busy.current = false;
      setRendering(null);
    }
  }

  const download = (output) => saveFile(output.url, output.name);
  const startRender = () => runRender(selected?.type === 'render' ? selected.id : undefined);
  return <div className={`studio${fullView ? ' is-full-view' : ''}`}>
    <header className={`topbar${fullView ? ' compact-topbar' : ''}`}>
      {fullView ? <div className="compact-brand">
        <strong className="brand-name">VideoNodes</strong><span aria-label={`Verzió ${version}`}>{version}</span>
      </div> : <div className="brand">
        <img className="brand-mark" src={brandIcon} width={58} height={58} alt="" />
        <div>
          <strong className="brand-name">VideoNodes</strong>
          <div className="brand-details"><span>Videó prezentáció készítő műhely</span><b>Verzió: {version}</b></div>
        </div>
      </div>}
      <div className="header-search" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setSearching(false); }}>
        <Search size={16} /><input ref={searchInput} tabIndex={fullView ? -1 : undefined} aria-label="Kártyák keresése" placeholder="Keresés a vásznon…" value={query} onFocus={() => setSearching(true)} onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); searchInput.current.blur(); } if (event.key === 'Enter' && searchResults[0]) selectNode(searchResults[0]); }} /><kbd>Ctrl K</kbd>
        {searching && <div className="search-results">{searchResults.length ? searchResults.map((node) => <button type="button" key={node.id} onClick={() => selectNode(node)}><NodeIcon type={node.type} /><span>{label[node.type]}{node.type === 'text' && <small>{node.data.text.split('\n')[0]}</small>}</span><ChevronRight size={15} /></button>) : <p>Nincs találat.</p>}</div>}
      </div>
      {fullView ? <div className="compact-actions" role="group" aria-label="Teljes nézet eszközei">
        <IconButton icon={PanelLeft} title="Kártyatár" aria-pressed={showSidebar} onClick={() => toggleTemporaryPanel('sidebar')} />
        <IconButton icon={PanelRight} title="Tulajdonságpanel" aria-pressed={showInspector} onClick={() => toggleTemporaryPanel('inspector')} />
        <IconButton icon={Terminal} title="Konzol" aria-pressed={showConsole} onClick={() => toggleTemporaryPanel('console')} />
        <IconButton icon={Search} title="Keresés a vásznon" onClick={() => searchInput.current.focus()} />
        <IconButton icon={Save} title={isSaving ? 'Mentés folyamatban' : 'Mentés'} disabled={isSaving} onClick={save} />
        <IconButton icon={rendering ? Activity : Play} className="compact-render" title={rendering ? `Renderelés · ${Math.round(rendering.progress)}%` : 'Renderelés'} disabled={Boolean(rendering)} onClick={startRender} />
        <IconButton icon={Minimize2} title="Vissza az alapnézetbe" ref={viewButton} onClick={() => changeView(false)} />
      </div> : <div className="top-actions">
        <IconButton icon={Settings2} title="Tulajdonságok megjelenítése" aria-pressed={inspector} onClick={() => setInspector(!inspector)} />
        <button type="button" className="button save-button" disabled={isSaving} aria-label="Mentés" onClick={save}><Save size={15} /><span>{isSaving ? 'Mentés…' : 'Mentés'}</span></button>
        <button type="button" className="button primary" disabled={Boolean(rendering)} onClick={startRender}>
          <Play size={14} fill="currentColor" /><span>{rendering ? `${Math.round(rendering.progress)}%` : 'Renderelés'}</span>
        </button>
      </div>}
    </header>

    <div className={`workbench${!fullView && showSidebar ? ' show-sidebar' : ''}${!fullView && showInspector ? ' show-inspector' : ''}`}>
      {showSidebar && <aside className="sidebar" aria-label="Kártyatár">
        <div className="sidebar-top"><LayoutGrid size={16} /><strong>Munkaterület</strong><IconButton icon={fullView ? X : PanelLeft} title="Oldalsáv elrejtése" onClick={() => fullView ? setTemporaryPanel(null) : setSidebar(false)} /></div>
        <div className="project-nav"><Folder size={16} /><span>{name || project.name}</span><span className={`status-dot ${dirty ? 'dirty' : ''}`} title={dirty ? 'Módosítások várnak mentésre' : 'Mentve'} /></div>
        <div className="sidebar-title"><span>KÁRTYATÁR</span><Grid3X3 size={13} /></div>
        <div className="palette">{nodeKinds.map((type) => <button type="button" className="palette-item" key={type} draggable onDragStart={(event) => { event.dataTransfer.setData('application/present-fflow', type); event.dataTransfer.effectAllowed = 'copy'; }} onClick={() => addNode(type)} title={`${label[type]} hozzáadása`}>
          <NodeIcon type={type} /><span className="palette-text"><strong>{label[type]}</strong><small>{descriptions[type]}</small></span><Plus className="palette-plus" size={15} />
        </button>)}</div>
        <div className="sidebar-bottom">
          {fullView && <button type="button" disabled={Boolean(rendering)} onClick={() => { setTemporaryPanel(null); openExample(); }}><LayoutTemplate size={16} /> Mintaprojekt megnyitása</button>}
          {project.previousStarter && <button type="button" disabled={Boolean(rendering)} onClick={openPreviousStarter}><History size={16} /> Régi mentés megnyitása</button>}
          <button type="button" onClick={() => setGalleryOpen(true)} aria-haspopup="dialog"><ArrowUpFromLine size={16} /> Projekt importálása</button>
          <button type="button" onClick={exportProject}><ArrowDownToLine size={16} /> Projekt exportálása</button>
          <button type="button" onClick={() => help.current.showModal()}><CircleHelp size={16} /> Súgó</button>
        </div>
      </aside>}

      <main className="editor" aria-label="Videófolyamat szerkesztője">
        {!fullView && <div className="editor-bar">
          <div className="editor-title">{!sidebar && <IconButton icon={PanelLeft} title="Oldalsáv megjelenítése" onClick={() => setSidebar(true)} />}<span className="editor-icon"><Layers3 size={15} /></span><h1>Folyamat</h1><span className="editor-breadcrumb"><ChevronRight size={14} />{name || project.name}</span></div>
          <div className="editor-view-actions">
            <button type="button" className="button" ref={viewButton} onClick={() => changeView(true)}><Maximize2 size={14} /> Teljes nézet</button>
            <button type="button" className="button" aria-pressed={allPanelsOpen} onClick={togglePanels}><PanelsTopLeft size={14} /> Bővített nézetek</button>
            <button type="button" className="button sample-button" aria-label="Mintaprojekt megnyitása" title="Mintaprojekt megnyitása" disabled={Boolean(rendering)} onClick={openExample}><LayoutTemplate size={14} /> Minta</button>
          </div>
          <span className="graph-count">{nodes.length} kártya <span>·</span> {edges.length} kapcsolat</span>
          <IconButton icon={PanelRight} title="Tulajdonságpanel" aria-pressed={inspector} onClick={() => setInspector(!inspector)} />
        </div>}

        <div className="flow-canvas" ref={canvas} onDragOver={(event) => { if (event.dataTransfer.types.includes('application/present-fflow')) { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; } }}
          onDrop={(event) => { event.preventDefault(); addNode(event.dataTransfer.getData('application/present-fflow'), flow.screenToFlowPosition({ x: event.clientX, y: event.clientY })); }}>
          <GraphContext.Provider value={{ nodes, edges, wireStyle, zoom, updateNode, updateImage, updateAudio, resizeNode, deleteNode, selectEdge, deleteEdge, runRender, rendering, outputs, download, activeSignals, reportPreviewSignals,
            editorNodeId, setEditorNodeId, openSourceEditor, closeNodeEditor }}>
            <ReactFlow className={groupMode ? 'group-selection-mode' : undefined} nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} colorMode="dark"
              fitView={!project.viewport} fitViewOptions={project.saved ? { padding: 0.12, maxZoom: 1 } : starterFit} defaultViewport={project.viewport}
              minZoom={0.22} maxZoom={2} nodesDraggable edgesReconnectable={false} deleteKeyCode={menuGroup ? null : ['Backspace', 'Delete']}
              zoomOnDoubleClick={false} onMove={(_, viewport) => setZoom(viewport.zoom)} onInit={(instance) => setZoom(instance.getZoom())}
              selectionOnDrag={groupMode} selectionMode={groupMode ? SelectionMode.Partial : SelectionMode.Full} panOnDrag={!groupMode}
              onSelectionEnd={() => { if (groupMode) setFinishGroupSelection(true); }}
              onPaneClick={fullView ? () => setTemporaryPanel(null) : undefined}
              onNodesChange={handleNodesChange}
              onEdgesChange={(changes) => { if (changes.some(({ type }) => type === 'remove')) setDirty(true); changeEdges(changes); }}
              isValidConnection={(connection) => canConnect(connection, nodes, edges)}
              onConnect={(connection) => { setEdges((old) => canConnect(connection, nodes, old) ? addEdge({ ...connection, type: edgeType }, old) : old); setDirty(true); announce('Kapcsolat létrehozva.'); }}
              ariaLabelConfig={{ 'node.a11yDescription.default': 'Enter a kártya kijelöléséhez. Delete a törléséhez.', 'edge.a11yDescription.default': 'Enter a kapcsolat kijelöléséhez. Delete a törléséhez.' }}>
              <Background gap={canvasGrid} size={canvasDot} offset={canvasDot / 2 - canvasGrid / 2} color="#f0f2f9b3" />
              <CardGroupOverlay groups={groups} nodes={nodes} flow={flow} onMove={moveGroup} selecting={groupMode}
                onOpen={(id, anchor) => setGroupMenu({ id, anchor })} />
              {nodes.length > 0 && <MiniMap position="bottom-right" ariaLabel="Vászon térképe" nodeColor={(node) => node.type === 'video' ? '#829cc2' : '#929aa4'} nodeBorderRadius={6} maskColor="rgba(18,20,23,.53)" pannable zoomable />}
            </ReactFlow>
          </GraphContext.Provider>
          {nodes.length === 0 && <div className="empty-graph"><Layers3 size={23} /><strong>A vászon üres</strong><span>Adj hozzá egy kártyát a kártyatárból.</span><button className="button" type="button" onClick={() => addNode('text')}><Plus size={15} /> Szövegkártya</button></div>}
          <div className="viewport-controls">
            <IconButton icon={Minus} title="Kicsinyítés" onClick={() => flow.zoomOut({ duration: 160 })} />
            <button type="button" className="zoom-value" title="Nagyítás visszaállítása" onClick={() => flow.zoomTo(1, { duration: 160 })}>{Math.round(zoom * 100)}%</button>
            <IconButton icon={Plus} title="Nagyítás" onClick={() => flow.zoomIn({ duration: 160 })} />
            <IconButton icon={Focus} className="fit-canvas" title="Minden kártya a nézetbe" onClick={() => flow.fitView({ padding: 0.13, maxZoom: 1, duration: 260 })} />
            <div className="canvas-arrangement" role="group" aria-label="Vászon rendezése">
              <IconButton icon={AlignHorizontalDistributeCenter} title="Kártyák automatikus elrendezése" disabled={!nodes.length} onClick={arrangeWorkspace} />
              <IconButton icon={CornerDownRight} title="Derékszögű összekötések" aria-pressed={wireStyle === 'orthogonal'} onClick={toggleWireStyle} />
              <IconButton icon={Group} title="Kártyák csoportosítása" disabled={nodes.length < 2} aria-pressed={groupMode} onClick={toggleGroupSelection} />
            </div>
          </div>
          {groupMode && <div className="group-selection-hint" role="status">Húzz kijelölőkeretet legalább két kártya köré. <kbd>Esc</kbd> a kilépéshez.</div>}
          {toast && <div className="toast" role="status">{toast}<IconButton icon={X} title="Értesítés bezárása" onClick={() => setToast('')} /></div>}
        </div>

        {showConsole && <section className={`console${consoleExpanded ? '' : ' collapsed'}`} aria-label="Konzol">
          <div className="console-bar">
            <IconButton icon={fullView ? X : consoleOpen ? ChevronDown : ChevronRight} title={fullView ? 'Konzol bezárása' : consoleOpen ? 'Konzol összecsukása' : 'Konzol megnyitása'}
              aria-expanded={consoleExpanded} onClick={() => fullView ? setTemporaryPanel(null) : setConsoleOpen(!consoleOpen)} />
            <button type="button" className={consoleTab === 'Konzol' ? 'active' : ''} onClick={() => { setConsoleTab('Konzol'); if (!fullView) setConsoleOpen(true); }}><Terminal size={15} /> Konzol <span className="log-count">{logs.length}</span></button>
            <button type="button" className={consoleTab === 'Renderelés' ? 'active' : ''} onClick={() => { setConsoleTab('Renderelés'); if (!fullView) setConsoleOpen(true); }}><Activity size={15} /> Renderelés</button>
            <span className="console-spacer" />
            {overallProgress !== undefined && <span className="console-percent" title="Teljes renderelés">{Math.round(overallProgress)}%</span>}
            <IconButton icon={Trash2} size={14} title="Napló ürítése" onClick={() => setLogs([])} />
          </div>
          {consoleExpanded && <div className="console-content" role="log" aria-label="Eseménynapló">
            {[...shownLogs].reverse().map((entry) => <div className={`log-row ${entry.kind}`} key={entry.id}><span className="log-indicator" /><time>{entry.at}</time><span className="log-area">{entry.area}</span><span>{entry.message}</span></div>)}
            {shownLogs.length === 0 && <div className="console-empty">Még nincs bejegyzés.</div>}
          </div>}
          {overallProgress !== undefined && <div className="render-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(overallProgress)} aria-label="Teljes renderelés"><span style={{ width: `${overallProgress}%` }} /></div>}
        </section>}
      </main>

      {showInspector && <aside className="inspector" aria-label="Tulajdonságok">
        <header className="inspector-header"><Settings2 size={17} /><h2>Tulajdonságok</h2><IconButton icon={X} title="Tulajdonságpanel bezárása" onClick={() => fullView ? setTemporaryPanel(null) : setInspector(false)} /></header>
        <details open><summary><Folder size={15} /> Projekt <ChevronDown size={14} /></summary><div className="detail-body">
          <label className="field">Projekt neve<input className="name-input" value={name} maxLength={64} onChange={(event) => { setName(event.target.value); setDirty(true); }} onBlur={() => setName((old) => old.trim() || project.name)} /></label>
          <div className="detail-row"><span>Állapot</span><span><span className={`status-dot ${dirty ? 'dirty' : ''}`} />{dirty ? 'Mentésre vár' : 'Mentve'}</span></div>
        </div></details>
        <details open><summary><Layers3 size={15} /> Kijelölés <ChevronDown size={14} /></summary><div className="detail-body">
          {selected ? <><div className="selected-node"><NodeIcon type={selected.type} /><strong>{label[selected.type]}</strong></div>
            {selected.type === 'text' && Object.entries(captionPhases).map(([phase, { label, effects }]) =>
              <div className="detail-row" key={phase}><span>{label}</span><span>{effects[phaseFor(selected.data, phase).effect]}</span></div>)}
            {selected.type === 'transition' && <div className="detail-row"><span>Váltási effekt</span><span>{transitionEffects[selected.data.effect]}</span></div>}
            {selected.type === 'render' && <div className="detail-row"><span>Felbontás</span><span>{resolutions[selected.data.resolution].label}</span></div>}
            <button className="detail-delete" type="button" onClick={() => deleteNode(selected.id)}><Trash2 size={14} /> Kártya törlése</button></>
            : selectedEdge ? <><div className="detail-row">Kijelölt kapcsolat</div><button className="detail-delete" type="button" onClick={() => deleteEdge(selectedEdge.id)}><Trash2 size={14} /> Kapcsolat törlése</button></>
              : <p className="detail-empty">Jelölj ki egy kártyát vagy kapcsolatot a vásznon.</p>}
        </div></details>
        <details open><summary><FileVideo size={15} /> Renderelés <ChevronDown size={14} /></summary><div className="detail-body">
          <div className="detail-row"><span>Motor</span><span>FFmpeg</span></div>
          <div className="detail-row"><span>Kimenet</span><span>{renderFormat.container} · {renderFormat.codec}</span></div>
          <div className="detail-row"><span>Állapot</span><span>{rendering?.phase ?? (result ? 'Elkészült' : 'Készen áll')}</span></div>
          {result && <button className="detail-delete" type="button" onClick={() => download(result)}><ArrowDownToLine size={14} /> {formats[result.format].container} letöltése</button>}
        </div></details>
        <div className="inspector-bottom"><button type="button" onClick={() => help.current.showModal()}><Command size={14} /> Billentyűparancsok</button></div>
      </aside>}
    </div>

    {!fullView && <footer className="statusbar"><span><span className={`status-dot ${rendering ? 'working' : ''}`} />{rendering ? rendering.phase : 'Munkatér kész'}</span><span><Activity size={13} /> FFmpeg <span className="status-sep" /> {dirty ? 'Nincs mentve' : <><Check size={13} /> Projekt mentve</>}</span></footer>}
    <input hidden ref={importInput} type="file" accept=".json,application/json" onChange={importProject} />
    {galleryOpen && <BackupGallery onSelect={(next, entry) => loadImportedProject(next, entry.source === 'starter' ? starterFit : undefined)}
      onImportFile={() => importInput.current.click()} onClose={() => setGalleryOpen(false)} />}
    {menuGroup && <CardGroupDialog key={menuGroup.id} group={menuGroup} anchor={groupMenu.anchor} onClose={() => setGroupMenu(null)}
      onApply={updateGroup} onDissolve={dissolveGroup} />}
    <dialog ref={help} className="help-dialog"><header><h2>A munkatér használata</h2><IconButton icon={X} title="Súgó bezárása" onClick={() => help.current.close()} /></header>
      <p>A kártyát a fejlécével mozgathatod, a jobb alsó sarkát húzva méretezheted. A vezeték középső pontjára kattintva megjelenik a Törlés gomb.</p>
      <p>Csoportosításhoz kattints a vászon alján a csoportosítás ikonjára, és húzz egy kijelölőkeretet. A keretet a Shift billentyűvel is megrajzolhatod, majd az ikonnal csoportosíthatod a kijelölt kártyákat. A csoportot a fejlécénél fogva mozgathatod.</p>
      <p>A Szöveg kártyákat a Jelenet bemenetekre, az Átmenet kártyákat a jelenetek közötti, jobb oldali bemenetekre kösd. A jelenetek sorszám szerint követik egymást. A Háttér bemenet az egész videóhoz ad hátteret. Szabad Háttér bemenetnél a videó háttere fekete.</p>
      <dl><dt>Projekt mentése</dt><dd><kbd>Ctrl</kbd> + <kbd>S</kbd></dd><dt>Keresés</dt><dd><kbd>Ctrl</kbd> + <kbd>K</kbd></dd><dt>Kijelölés törlése</dt><dd><kbd>Delete</kbd></dd><dt>Nagyítás</dt><dd>Egérgörgő</dd></dl>
    </dialog>
  </div>;
}

const root = createRoot(document.getElementById('root'));
getInitialProject().then((project) => root.render(<ReactFlowProvider><App project={project} /></ReactFlowProvider>));
