import { useState } from "react";
import {
  cloudConfigured,
  cloudModel,
  deviceAvailability,
  firebaseConfigured,
  localDebug,
} from "./firebase";

export function Configuration() {
  const [availability, setAvailability] = useState("Not checked");
  return (
    <section className="panel">
      <h2>Firebase coaching</h2>
      <dl className="config-list">
        <div>
          <dt>Firebase Web app</dt>
          <dd>{firebaseConfigured ? "Configured" : "Not configured"}</dd>
        </div>
        <div>
          <dt>Cloud App Check</dt>
          <dd>
            {cloudConfigured
              ? localDebug
                ? "Local debug mode · register this origin’s token"
                : "Site key configured · live access must be verified"
              : "Not configured"}
          </dd>
        </div>
        <div>
          <dt>Cloud model</dt>
          <dd>{cloudModel}</dd>
        </div>
        <div>
          <dt>Chrome device model</dt>
          <dd>{availability}</dd>
        </div>
      </dl>
      <button
        onClick={() =>
          void deviceAvailability()
            .then(setAvailability)
            .catch(() => setAvailability("Could not check"))
        }
      >
        Check device availability
      </button>
      <p className="subtle">
        Availability checks support, not successful inference. A successful hint
        shows its actual Firebase inference source.
      </p>
      <details>
        <summary>Configure coaching locally</summary>
        <ol>
          <li>
            Copy <code>.env.example</code> to <code>.env.local</code> in the
            SkillProof folder.
          </li>
          <li>
            Add your Firebase Web app’s apiKey, projectId and appId. Enable
            Firebase AI Logic with the Gemini Developer API.
          </li>
          <li>
            For localhost development, set{" "}
            <code>VITE_APPCHECK_LOCAL_DEBUG=true</code>. Register the generated
            debug token privately in Firebase Console → App Check → Apps →
            Manage debug tokens. Keep the token out of chat and Git.
          </li>
          <li>
            Restart the development server. Open a practice project and request
            a hint.
          </li>
          <li>
            Device hints require supported desktop Chrome and a downloaded
            model. Production cloud coaching needs an App Check site key
            registered for the deployed domain. Debug mode is disabled in
            production builds.
          </li>
        </ol>
      </details>
    </section>
  );
}
