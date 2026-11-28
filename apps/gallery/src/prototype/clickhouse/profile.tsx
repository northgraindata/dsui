/* The shared query profile, with what each index skipped beside a read. */
import { ProfileView as Graph, type Operator } from "../shared/profile";
import { Bar } from "../shared/records";
import type { Profile, Read } from "./profile-data";

function IndexSteps({ node }: { node: Read }) {
  if (!node.index) return null;
  const { granules, steps } = node.index;
  return (
    <section>
      <h3>Granules left after each index</h3>
      {steps.map((step) => (
        <div className="pf-step" key={step.index}>
          <span>
            <strong>{step.index}</strong>
            <small>{step.left.toLocaleString("en")}</small>
          </span>
          <Bar
            share={step.left / granules}
            tone={step.left / granules > 0.4 ? "warn" : "good"}
            label={`${step.left} of ${granules} granules left`}
          />
          <code title={step.condition}>{step.condition}</code>
        </div>
      ))}
    </section>
  );
}

export const ProfileView = ({ profile }: { profile: Profile }) => (
  <Graph
    profile={profile}
    extra={(node: Operator) => <IndexSteps node={node} />}
  />
);
