import {PortalBoundary} from "./shared/errorReporting";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Suspense } from "react";
import StudentApp from "@student/App";
import { ScreenLoading } from "@shared/ScreenState";
import { initNative } from "@shared/lib/native";
import { playOpening } from "@shared/lib/opening";
import "./index.css";

void playOpening();
void initNative();
createRoot(document.getElementById("root")!).render(
  <PortalBoundary><BrowserRouter><Suspense fallback={<ScreenLoading/>}><StudentApp/></Suspense></BrowserRouter></PortalBoundary>
);
