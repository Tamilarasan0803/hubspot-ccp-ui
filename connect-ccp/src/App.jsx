import { useEffect, useRef, useState } from "react";
import "amazon-connect-streams";
import "./App.css";

export default function App() {
  const initializedRef = useRef(false);
  const contactRef = useRef(null);
  const agentRef = useRef(null);

  const [agentState, setAgentState] = useState("Loading...");
  const [callState, setCallState] = useState("IDLE");
  const [callerNumber, setCallerNumber] = useState("—");
  const [isOnHold, setIsOnHold] = useState(false);

  // HubSpot states
  const [insuranceId, setInsuranceId] = useState("");
  const [customer, setCustomer] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  /* ================= CCP INIT ================= */
  useEffect(() => {
    if (!window.connect || initializedRef.current) return;
    initializedRef.current = true;

    window.connect.core.initCCP(
      document.getElementById("ccp-container"),
      {
        ccpUrl: "https://p3f-test.my.connect.aws/ccp-v2",
        loginPopup: true,
        softphone: { allowFramedSoftphone: true }
      }
    );

    window.connect.core.onInitialized(() => {
      const waitForAgent = () => {
        try {
          window.connect.agent((agent) => {
            agentRef.current = agent;
            setAgentState(agent.getState().name);

            agent.onStateChange((state) => {
              setAgentState(state.newState);
            });

            window.connect.contact((contact) => {
              contactRef.current = contact;

              const number =
                contact.getInitialConnection()
                  ?.getEndpoint()
                  ?.phoneNumber || "Unknown";

              setCallerNumber(number);
              setCallState("INCOMING");

              contact.onConnected(() => setCallState("CONNECTED"));

              contact.onEnded(() => {
                setCallState("IDLE");
                setCallerNumber("—");
                setIsOnHold(false);
                setInsuranceId("");
                setCustomer(null);
                setError("");
                contactRef.current = null;
              });
            });
          });
        } catch {
          setTimeout(waitForAgent, 500);
        }
      };
      waitForAgent();
    });
  }, []);

  /* ================= CALL CONTROLS ================= */
  const acceptCall = () => contactRef.current?.accept();

  const declineCall = () => {
    const contact = contactRef.current;
    if (!contact) return;

    contact.accept();
    setTimeout(() => {
      contact.getActiveInitialConnection()?.destroy();
    }, 400);
  };

  const holdCall = () => {
    contactRef.current?.getActiveInitialConnection()?.hold();
    setIsOnHold(true);
  };

  const resumeCall = () => {
    contactRef.current?.getActiveInitialConnection()?.resume();
    setIsOnHold(false);
  };

  /* ================= HUBSPOT FETCH ================= */
  const fetchHubSpotData = async () => {
    if (!insuranceId.trim()) {
      setError("Please enter Insurance ID");
      return;
    }

    setLoading(true);
    setError("");
    setCustomer(null);

    try {
      const res = await fetch(
        `https://tjfizvjk39.execute-api.us-east-1.amazonaws.com/hubspot/get-contact?insurance_id=${insuranceId}`
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || "Customer not found");
      }

      setCustomer(data);
    } catch (err) {
      setError(err.message || "Failed to fetch HubSpot data");
    } finally {
      setLoading(false);
    }
  };

  // Enabled in DEV always, PROD only when connected
  const canFetch =
    callState === "CONNECTED" || import.meta.env.DEV;

  /* ================= UI ================= */
  return (
    <div className="app">
      <div id="ccp-container" className="ccp" />

      <div className="custom-ccp">
        <h2>Custom CCP</h2>

        {/* Agent */}
        <div className="card">
          <label>Agent State</label>
          <h3>{agentState}</h3>
        </div>

        {/* Caller */}
        <div className="card">
          <label>Caller</label>
          <h3>{callerNumber}</h3>
          <p>Status: {callState}</p>

          {callState === "INCOMING" && (
            <div className="row">
              <button className="btn green" onClick={acceptCall}>
                Accept
              </button>
              <button className="btn red" onClick={declineCall}>
                Decline
              </button>
            </div>
          )}

          {callState === "CONNECTED" && (
            <div className="row">
              {!isOnHold ? (
                <button className="btn yellow" onClick={holdCall}>
                  Hold
                </button>
              ) : (
                <button className="btn green" onClick={resumeCall}>
                  Resume
                </button>
              )}
            </div>
          )}

          <hr />

          {/* HubSpot Input */}
          <input
            type="text"
            placeholder="Enter Insurance ID"
            value={insuranceId}
            onChange={(e) => setInsuranceId(e.target.value)}
            className="input"
          />

          <button
            className="btn blue"
            disabled={!canFetch}
            onClick={fetchHubSpotData}
          >
            HubSpot Data
          </button>

          {loading && <p>Loading customer data...</p>}
          {error && <p className="error">{error}</p>}

          {/* HubSpot Card */}
          {customer && (
            <div className="hubspot-card">
              <div className="hubspot-header">
                <div className="avatar">
                  {customer.name?.charAt(0).toUpperCase()}
                </div>

                <div>
                  <h4>{customer.name}</h4>
                  <span className="sub-text">HubSpot Contact</span>
                </div>

                <span
                  className={`status-badge ${
                    customer.policy_status === "Active"
                      ? "active"
                      : "inactive"
                  }`}
                >
                  {customer.policy_status}
                </span>
              </div>

              <div className="hubspot-body">
                <div className="info-row">
                  <span className="label">📞 Phone</span>
                  <span>{customer.phone}</span>
                </div>

                <div className="info-row">
                  <span className="label">📧 Email</span>
                  <span>{customer.email}</span>
                </div>

                <div className="info-row">
                  <span className="label">🆔 Insurance ID</span>
                  <span>{customer.insurance_id}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
