import supportWorkflow from "../../examples/project-tutor/src/support_workflow.py?raw";

export function demoSource() {
  return new File([supportWorkflow], "support_workflow.py", {
    type: "text/plain",
  });
}
