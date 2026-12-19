import type { CSSProperties } from "react";
import DocumentView from "./components/DocumentView";
import ImageView from "./components/ImageView";
import { isImageFile } from "./workspace/documentTypes";
import ScrollArea from "./components/ScrollArea";
import SettingsPanel from "./components/SettingsPanel";
import Sidebar from "./components/Sidebar";
import SidebarResizer from "./components/SidebarResizer";
import StatusBar from "./components/StatusBar";
import TabBar from "./components/TabBar";
import WindowHandle from "./components/WindowHandle";
import WorkbenchOverlays from "./components/WorkbenchOverlays";
import {
  EmptyWorkspace,
  ErrorNotice,
  RecoveryNotice,
  SampleNotice,
} from "./components/WorkspaceNotices";
import { useDocumentSummaries } from "./workspace/selectors";
import { useWorkspace } from "./workspace/store";
import { installUpdate } from "./workbench/actions";
import { useAppearance, useWorkbench } from "./workbench/hooks";
import { isModalOpen, useUi } from "./workbench/uiStore";
import styles from "./App.module.css";

function ContentPanel() {
  const busy = useWorkspace((state) => state.busy);
  const activeId = useWorkspace((state) => state.activeId);
  const settingsOpen = useUi((state) => state.settingsOpen);
  const activeDocument = useDocumentSummaries().find(
    (document) => document.id === activeId,
  );
  return (
    <div className={styles.contentPanel} aria-busy={busy}>
      <RecoveryNotice />
      <ErrorNotice />
      {settingsOpen ? (
        <ScrollArea
          id="settings-panel"
          role="tabpanel"
          aria-labelledby="settings-tab"
          className={styles.settingsArea}
          viewportClassName={styles.settingsContainer}
        >
          <SettingsPanel onInstallUpdate={installUpdate} />
        </ScrollArea>
      ) : activeDocument && isImageFile(activeDocument.id) ? (
        <ImageView key={activeDocument.id} document={activeDocument} />
      ) : activeDocument ? (
        <DocumentView document={activeDocument} />
      ) : (
        <EmptyWorkspace />
      )}
      <SampleNotice />
    </div>
  );
}

export default function App() {
  useAppearance();
  useWorkbench();
  const sidebar = useWorkspace((state) => state.layout.sidebar);
  const sidebarWidth = useWorkspace((state) => state.layout.sidebarWidth);
  const modal = useUi(isModalOpen);
  return (
    <>
      <div className={styles.app} inert={modal}>
        <div
          className={`${styles.workbench} ${!sidebar ? styles.sidebarHidden : ""}`}
          style={{ "--sidebar-width": `${sidebarWidth}px` } as CSSProperties}
          data-tauri-drag-region
        >
          <WindowHandle />
          {sidebar ? <Sidebar /> : null}
          {/* Rendered while closed too, as the edge handle that reopens the
              sidebar; the same element keeps the pointer while it opens. */}
          <SidebarResizer />
          <main className={styles.main}>
            <TabBar />
            <ContentPanel />
          </main>
        </div>
        <StatusBar />
      </div>
      <WorkbenchOverlays />
    </>
  );
}
