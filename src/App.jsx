import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  BrowserRouter,
  Routes,
  Route,
  useLocation,
  useNavigate,
} from "react-router-dom";

import LandingPage from "./components/LandingPage";
import Header from "./components/Header";
import FilterForm from "./components/FilterForm";
import AnalysisPanel from "./components/AnalysisPanel";
import SignalFilteringPage from "./components/SignalFilteringPage";
import SignalFlow from "./components/SignalFlow";
import FilterGraphs from "./components/FilterGraphs";

import { designFilter } from "./services/filterService";

import "./App.css";

const INITIAL_CONFIG = {
  filterType: "lowpass",
  filterFamily: "butter",
  samplingFrequency: 8000,
  passbandFrequency: 1000,
  stopbandFrequency: 1500,
  passbandRipple: 1,
  stopbandAttenuation: 40,
  passbandFrequency_2: 2000,
  stopbandFrequency_2: 2500,
};

const fadeUp = {
  hidden: {
    opacity: 0,
    y: 22,
  },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.55,
      ease: [0.22, 1, 0.36, 1],
    },
  },
};

// Scroll to top when the route changes.
function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({
      top: 0,
      left: 0,
      behavior: "instant",
    });
  }, [pathname]);

  return null;
}

// Warning and feature preview for features requiring a filter.
function FilterRequiredNotice({ feature }) {
  const navigate = useNavigate();

  const isAudio = feature === "Audio Filtering";

  return (
    <section className="feature-lock-section">
      <div className="feature-lock-card">
        <div className="feature-lock-top">
          <div className="feature-lock-icon">{isAudio ? "♫" : "〰"}</div>

          <span className="feature-lock-status">
            <span className="lock-status-dot" />
            FEATURE LOCKED
          </span>
        </div>

        <p className="feature-lock-eyebrow">
          {isAudio ? "SP—03 / AUDIO PROCESSING" : "SP—03 / FILTER ANALYSIS"}
        </p>

        <h2>
          {isAudio ? (
            <>
              Hear the difference.
              <br />
              <span>See your filter in action.</span>
            </>
          ) : (
            <>
              Explore your filter.
              <br />
              <span>Understand its behaviour.</span>
            </>
          )}
        </h2>

        <p className="feature-lock-description">
          {isAudio
            ? "Upload an audio file or record directly using your microphone. Apply your designed digital filter, listen to the original and filtered audio, compare waveforms, and export your results."
            : "Explore magnitude response, phase response, poles, zeros, and other filter characteristics after successfully designing your filter."}
        </p>

        {isAudio && (
          <div className="feature-lock-benefits">
            <div>
              <span>♫</span>
              <p>Upload audio</p>
            </div>

            <div>
              <span>◉</span>
              <p>Record audio</p>
            </div>

            <div>
              <span>〰</span>
              <p>Compare waveforms</p>
            </div>

            <div>
              <span>↓</span>
              <p>Export WAV</p>
            </div>
          </div>
        )}

        <div className="feature-lock-bottom">
          <div className="feature-lock-message">
            <span>!</span>
            <p>Design your digital filter first to unlock this feature.</p>
          </div>

          <button
            type="button"
            className="feature-lock-button"
            onClick={() => navigate("/designer")}
          >
            <span>Design Filter to Unlock</span>
            <span className="feature-lock-button-arrow">↗</span>
          </button>
        </div>
      </div>
    </section>
  );
}

// Filter designer page.
function HomePage({ config, setConfig, result, setResult }) {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [pipelineStatus, setPipelineStatus] = useState(
    result ? "designed" : "idle",
  );

  async function handleDesign() {
    setLoading(true);
    setError("");
    setResult(null);
    setPipelineStatus("processing");

    try {
      const data = await designFilter(config);

      setResult({
        ...data,
        passband_ripple: config.passbandRipple,
        stopband_attenuation: config.stopbandAttenuation,
        passband_frequency: config.passbandFrequency,
        stopband_frequency: config.stopbandFrequency,
        passband_frequency_2: config.passbandFrequency_2,
        stopband_frequency_2: config.stopbandFrequency_2,
      });

      setPipelineStatus("designed");
    } catch (err) {
      setError(
        err.message || "Something went wrong while designing the filter.",
      );

      setPipelineStatus("error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="app">
      <motion.div
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
      >
        <Header />
      </motion.div>

      <main className="dashboard">
        <motion.section
          className="page-heading"
          variants={fadeUp}
          initial="hidden"
          animate="visible"
        >
          <div>
            <p className="eyebrow">
              <span className="eyebrow-marker" />
              SIGNAL PROCESSING WORKSPACE
            </p>

            <h2>
              Design your{" "}
              <span className="heading-accent">digital filter.</span>
            </h2>

            <p className="subtitle">
              Configure your specifications and analyze the filter response.
            </p>
          </div>

          <motion.div
            className="heading-index"
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.3, duration: 0.5 }}
          >
            <span>MODULE</span>
            <strong>SP—02</strong>
            <span>FILTER DESIGN</span>
          </motion.div>
        </motion.section>

        <SignalFlow status={pipelineStatus} filterType={config.filterType} />

        <motion.div
          className="workspace"
          initial="hidden"
          animate="visible"
          variants={{
            hidden: {},
            visible: {
              transition: {
                staggerChildren: 0.14,
                delayChildren: 0.18,
              },
            },
          }}
        >
          <motion.div variants={fadeUp}>
            <FilterForm
              config={config}
              setConfig={setConfig}
              onDesign={handleDesign}
              loading={loading}
            />
          </motion.div>

          <motion.div variants={fadeUp}>
            <AnalysisPanel result={result} error={error} config={config} />
          </motion.div>
        </motion.div>

        {/* Audio feature preview or actual audio filtering */}
        <motion.div
          variants={fadeUp}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.12 }}
        >
          {result ? (
            <SignalFilteringPage filterDetails={result} />
          ) : (
            <FilterRequiredNotice feature="Audio Filtering" />
          )}
        </motion.div>

        <motion.footer
          className="footer"
          initial={{ opacity: 0 }}
          whileInView="visible"
          viewport={{ once: true }}
          transition={{ duration: 0.7 }}
        >
          <span>FilterLab · SP03 Digital Signal Processing</span>
          <span>Built for signal processing</span>
        </motion.footer>
      </main>
    </div>
  );
}

// Page transition wrapper.
function AnimatedPage({ children }) {
  return (
    <motion.div
      initial={{
        opacity: 0,
        y: 12,
      }}
      animate={{
        opacity: 1,
        y: 0,
      }}
      exit={{
        opacity: 0,
        y: -8,
      }}
      transition={{
        duration: 0.3,
        ease: "easeInOut",
      }}
    >
      {children}
    </motion.div>
  );
}

// Application routes.
function AnimatedRoutes({ config, setConfig, result, setResult }) {
  const location = useLocation();

  return (
    <>
      <ScrollToTop />

      <AnimatePresence mode="wait" initial={false}>
        <Routes location={location} key={location.pathname}>
          <Route
            path="/"
            element={
              <AnimatedPage>
                <LandingPage />
              </AnimatedPage>
            }
          />

          <Route
            path="/designer"
            element={
              <AnimatedPage>
                <HomePage
                  config={config}
                  setConfig={setConfig}
                  result={result}
                  setResult={setResult}
                />
              </AnimatedPage>
            }
          />

          <Route
            path="/filter-graphs"
            element={
              <AnimatedPage>
                {result ? (
                  <FilterGraphs result={result} />
                ) : (
                  <FilterRequiredNotice feature="Frequency Response" />
                )}
              </AnimatedPage>
            }
          />
        </Routes>
      </AnimatePresence>
    </>
  );
}

// Main application.
function App() {
  const [config, setConfig] = useState(INITIAL_CONFIG);
  const [result, setResult] = useState(null);

  return (
    <BrowserRouter>
      <AnimatedRoutes
        config={config}
        setConfig={setConfig}
        result={result}
        setResult={setResult}
      />
    </BrowserRouter>
  );
}

export default App;
