// Topics P19–P22, P25 — researched 2026-12-13
const OP = 'https://github.com/apache/flink-kubernetes-operator/blob/main/';

export const phases = [
  {
    num: '19',
    title: 'Deployment: standalone, Docker, YARN, native Kubernetes and HA',
    objective: `Learn how a Flink cluster is born on each resource provider, from standalone scripts to native Kubernetes where the ResourceManager itself creates TaskManager pods, and how application mode, session mode and the HA services keep a job alive when the JobManager dies. You will be able to stand up an HA cluster on kind, kill its leader on purpose and explain from the code which ConfigMap, lease and state handle brought it back.`,
    method: [
      'Deploy the same job standalone, on Docker and on kind.',
      'Trace one TaskManager pod from request to registration.',
      'Kill the leader JobManager and read the HA ConfigMaps.',
      'Diff application mode and session mode entry points.',
    ],
    read: [
      ['docs/deployment/overview/', 'Application vs session mode, the deployment matrix'],
      ['docs/deployment/resource-providers/native_kubernetes/', ''],
      ['docs/deployment/resource-providers/standalone/docker/', ''],
      ['docs/deployment/resource-providers/yarn/', ''],
      ['docs/deployment/ha/overview/', ''],
      ['docs/deployment/ha/kubernetes_ha/', ''],
      ['docs/deployment/ha/zookeeper_ha/', ''],
      ['docs/deployment/config/', 'config.yaml, the flat vs nested YAML rules'],
      ['docs/deployment/security/security-ssl/', ''],
      ['docs/deployment/security/security-delegation-token/', ''],
    ],
    code: [
      ['flink-kubernetes/src/main/java/org/apache/flink/kubernetes/KubernetesResourceManagerDriver.java', '<code>requestResource()</code>, <code>releaseResource()</code> and the pod callback handler (<code>onAdded</code>, <code>onModified</code>, <code>onDeleted</code>, <code>onError</code>): how a slot request becomes a TaskManager pod and how a terminated pod is reported back. Read it next to <code>flink-runtime/src/main/java/org/apache/flink/runtime/resourcemanager/active/ActiveResourceManager.java</code>, which counts pending workers and decides when to request more.'],
      ['flink-kubernetes/src/main/java/org/apache/flink/kubernetes/KubernetesClusterDescriptor.java', '<code>deployApplicationCluster()</code>, <code>deploySessionCluster()</code>, <code>deployClusterInternal()</code>: what <code>flink run-application --target kubernetes-application</code> actually creates (Deployment, services, ConfigMaps) and where the cluster-id becomes the owner of every object.'],
      ['flink-kubernetes/src/main/java/org/apache/flink/kubernetes/kubeclient/factory/KubernetesJobManagerFactory.java', '<code>buildKubernetesJobManagerSpecification()</code>: the ordered decorator chain (<code>InitJobManagerDecorator</code>, <code>PodTemplateMountDecorator</code>, services, Flink conf mount). Compare <code>KubernetesTaskManagerFactory.buildTaskManagerKubernetesPod()</code> and see where a pod template is merged with Flink\'s own settings and which side wins.'],
      ['flink-kubernetes/src/main/java/org/apache/flink/kubernetes/highavailability/KubernetesStateHandleStore.java', '<code>addAndLock()</code>, <code>replace()</code>, <code>releaseAndTryRemove()</code>: checkpoint pointers live in ConfigMaps guarded by the leader annotation and resourceVersion, while the actual metadata sits in <code>high-availability.storageDir</code>. Pair it with <code>KubernetesLeaderElector.java</code> (lease on a ConfigMap) and <code>KubernetesLeaderElectionHaServices.java</code>.'],
      ['flink-runtime/src/main/java/org/apache/flink/runtime/highavailability/zookeeper/ZooKeeperLeaderElectionHaServices.java', 'The ZooKeeper flavour of the same contract; compare with the Kubernetes one and with <code>HighAvailabilityServicesUtils.createHighAvailabilityServices()</code>, which picks the implementation from <code>high-availability.type</code>.'],
      ['flink-clients/src/main/java/org/apache/flink/client/deployment/application/ApplicationClusterEntryPoint.java', 'The base of every application-mode entry point (<code>KubernetesApplicationClusterEntrypoint</code>, <code>YarnApplicationClusterEntryPoint</code>, <code>StandaloneApplicationClusterEntryPoint</code>): user <code>main()</code> runs inside the JobManager, so the client never ships a JobGraph.'],
      ['flink-yarn/src/main/java/org/apache/flink/yarn/YarnResourceManagerDriver.java', '<code>requestResource()</code> and <code>onContainersAllocated()</code>: the YARN twin of the Kubernetes driver; notice how container matching by priority replaces pod names.'],
      ['flink-core/src/main/java/org/apache/flink/configuration/GlobalConfiguration.java', '<code>loadConfiguration()</code>: how <code>config.yaml</code> is located and parsed (and what happens to a legacy <code>flink-conf.yaml</code>); then <code>flink-runtime/src/main/java/org/apache/flink/runtime/security/SecurityUtils.java</code> <code>install()</code> for Kerberos and delegation-token setup at process start.'],
    ],
    specimen: {
      type: 'commands',
      title: 'Local Kubernetes lab · copy and run',
      items: [
        ['kind cluster', `# Docker, kind, kubectl and helm on PATH
kind create cluster --name flink-lab
kubectl cluster-info --context kind-flink-lab
kubectl get nodes`],
        ['cert-manager plus the operator via Helm', `# the operator webhook needs cert-manager (operator quick start)
kubectl apply -f https://github.com/cert-manager/cert-manager/releases/latest/download/cert-manager.yaml
kubectl -n cert-manager rollout status deploy/cert-manager-webhook
helm repo add flink-operator-repo https://downloads.apache.org/flink/flink-kubernetes-operator-1.16.1/
helm install flink-kubernetes-operator flink-operator-repo/flink-kubernetes-operator
kubectl get pods
helm list`],
        ['MinIO as the S3 checkpoint store', `kubectl create deployment minio --image=minio/minio -- minio server /data
kubectl expose deployment minio --port=9000
kubectl rollout status deploy/minio
# default lab credentials minioadmin/minioadmin; create the bucket
kubectl run mc --rm -it --restart=Never --image=minio/mc --command -- \\
  sh -c "mc alias set lab http://minio:9000 minioadmin minioadmin && mc mb lab/flink"`],
        ['FlinkDeployment with Kubernetes HA and S3 checkpoints', `kubectl apply -f - <<'EOF'
apiVersion: flink.apache.org/v1beta1
kind: FlinkDeployment
metadata:
  name: ha-lab
spec:
  image: flink:2.2
  flinkVersion: v2_2
  serviceAccount: flink
  flinkConfiguration:
    taskmanager.numberOfTaskSlots: "2"
    high-availability.type: kubernetes
    high-availability.storageDir: s3://flink/ha
    execution.checkpointing.interval: 10s
    execution.checkpointing.dir: s3://flink/checkpoints
    execution.checkpointing.savepoint-dir: s3://flink/savepoints
    s3.endpoint: http://minio:9000
    s3.path.style.access: "true"
    s3.access-key: minioadmin
    s3.secret-key: minioadmin
  podTemplate:
    spec:
      containers:
        - name: flink-main-container
          env:
            # must match the jar name in /opt/flink/opt of the image
            - name: ENABLE_BUILT_IN_PLUGINS
              value: flink-s3-fs-presto-2.2.0.jar
  jobManager:
    replicas: 1
    resource: { memory: "1600m", cpu: 0.5 }
  taskManager:
    resource: { memory: "1728m", cpu: 0.5 }
  job:
    jarURI: local:///opt/flink/examples/streaming/StateMachineExample.jar
    parallelism: 2
    upgradeMode: last-state
EOF
kubectl get flinkdeployment ha-lab -w`],
        ['Port-forward the web UI and watch', `kubectl port-forward svc/ha-lab-rest 8081
# http://localhost:8081 ; in another shell:
kubectl logs -f deploy/ha-lab
kubectl get configmaps -l app=ha-lab
kubectl get flinkdeployment ha-lab -o yaml | less`],
        ['Kill the JobManager pod', `kubectl get pods -l app=ha-lab,component=jobmanager
kubectl delete pod -l app=ha-lab,component=jobmanager
kubectl get pods -l app=ha-lab -w
# after restart: which checkpoint was restored?
kubectl logs deploy/ha-lab | grep -i "restor"
kubectl get configmaps -l app=ha-lab,configmap-type=high-availability -o yaml | grep -i checkpoint`],
      ],
    },
    ex: [
      ['warm', 'One job, three homes', 'Run <code>StateMachineExample</code> on <code>bin/start-cluster.sh</code>, on the official Docker image in application mode, and on kind with <code>--target kubernetes-application</code>. For each, record which entry-point class the JobManager log names and where <code>config.yaml</code> came from (<code>GlobalConfiguration.loadConfiguration()</code>).'],
      ['warm', 'Read the objects native Kubernetes creates', 'Deploy a native Kubernetes session cluster, then list every Deployment, Service, ConfigMap and pod it made. Map each to the decorator in <code>KubernetesJobManagerFactory</code> or <code>KubernetesTaskManagerFactory</code> that produced it, and show which field your pod template overrode and which one Flink overwrote.'],
      ['deep', 'Follow a pod from request to slot', 'Break in <code>KubernetesResourceManagerDriver.requestResource()</code> and in the pod callback handler while a job with parallelism 6 and 2 slots per TaskManager starts. Log the pending-worker counts in <code>ActiveResourceManager</code> and explain why it requests exactly three pods, then delete one TaskManager pod and trace the replacement request.'],
      ['deep', 'HA failover, measured', 'Run the lab recipe with checkpoints every 10 s, kill the JobManager pod twenty times in a loop, and record the time from deletion to RUNNING and the restored checkpoint id each time. Explain from <code>KubernetesStateHandleStore</code> and <code>KubernetesLeaderElector</code> why no acknowledged checkpoint is lost and what the lease duration contributes to the gap.'],
      ['brutal', 'Split brain on purpose', 'Set <code>kubernetes.jobmanager.replicas: 2</code>, then use a NetworkPolicy to cut the leader off from the API server while it can still reach TaskManagers. Show from logs and the ConfigMap annotations how leadership moves, prove the old leader stops writing via the resourceVersion checks in <code>KubernetesStateHandleStore.replace()</code>, and write up the window in which two JobManagers believed they led.'],
      ['brutal', 'ZooKeeper vs Kubernetes HA under chaos', 'Run the same job with ZooKeeper HA (a three-node ZooKeeper on kind) and with Kubernetes HA, and inject the same faults: kill leader, kill ZooKeeper quorum member, pause the API server. Produce a table of recovery times and failure modes, citing <code>ZooKeeperLeaderElectionHaServices</code> and <code>KubernetesLeaderElectionHaServices</code> for each difference.'],
    ],
    check: [
      'In <code>KubernetesStateHandleStore</code>, what does <code>addAndLock()</code> store in the ConfigMap and what does it store in <code>high-availability.storageDir</code>, and why is the split necessary?',
      'In <code>KubernetesJobManagerFactory.buildKubernetesJobManagerSpecification()</code>, in what order are decorators applied, and which one merges the user pod template?',
      'When the Kubernetes pod callback reports a TaskManager pod as terminated, which method in <code>ActiveResourceManager</code> handles it and how does it decide whether to request a replacement?',
    ],
    further: [
      ['BLOG', 'How to natively deploy Flink on Kubernetes with High-Availability', 'https://flink.apache.org/2021/02/10/how-to-natively-deploy-flink-on-kubernetes-with-high-availability-ha/', 'The authors of native K8s HA explain the ConfigMap design.'],
      ['ISSUE', 'FLINK-12884: FLIP-144 Native Kubernetes HA Service', 'https://issues.apache.org/jira/browse/FLINK-12884', 'The umbrella ticket and design for Kubernetes HA.'],
      ['VIDEO', 'Integrate Flink with Kubernetes natively (Yang Wang)', 'https://www.youtube.com/watch?v=pdFPr_VOWTU', 'The native Kubernetes integration explained by its main author.'],
      ['BLOG', 'Apache Flink FLIP-6: Dynamic Resource Management', 'https://www.alibabacloud.com/blog/apache-flink-flip-6-dynamic-resource-management-for-optimized-cluster-deployment_602195', 'Why the ResourceManager drivers look the way they do.'],
      ['BLOG', 'Flink High Availability: ZooKeeper vs Kubernetes HA Services', 'https://www.osseva.io/blog/flink-high-availability-zookeeper-vs-kubernetes', 'Side-by-side trade-offs for the brutal exercise.'],
      ['BLOG', 'Apache Flink on Kubernetes (Airbnb)', 'https://airbnb.tech/open-source/apache-flink-on-kubernetes/', 'A large migration to Kubernetes and the node-rotation restarts it caused.'],
      ['BLOG', 'Get Running with Apache Flink on Kubernetes, part 1', 'https://www.decodable.co/blog/get-running-with-apache-flink-on-kubernetes-1', 'Hands-on images, session and application mode.'],
      ['BLOG', 'Flink on Kubernetes: how, why and best practices', 'https://xebia.com/blog/flink-on-kubernetes-how-and-why/', 'Practitioner checklist for production K8s clusters.'],
      ['DOCS', 'Amazon EMR on EKS: HA for Flink operators and applications', 'https://docs.aws.amazon.com/emr/latest/EMR-on-EKS-DevelopmentGuide/jobruns-flink-using-ha.html', 'How a managed service wires JobManager HA.'],
      ['VIDEO', 'Interview: Deploying Flink with the new Kubernetes operator', 'https://www.youtube.com/watch?v=P1G2yFbRpns', 'Why native mode plus an operator beat standalone on K8s.'],
      ['BLOG', 'Apache Flink security: threat model and deployment', 'https://www.xenonstack.com/blog/apache-flink-security', 'TLS, REST auth and what Flink does not protect.'],
      ['FORUM', 'Stack Overflow: Flink SQL with Kerberized Kafka on YARN', 'https://stackoverflow.com/questions/70828481/when-my-flink-sql-uses-kafka-with-kerberos-authentication-and-submits-it-to-yarn', 'A real Kerberos and delegation-token failure on YARN.'],
    ],
  },
  {
    num: '20',
    title: 'The Kubernetes operator and the autoscaler',
    objective: `Read apache/flink-kubernetes-operator as a control loop: CRDs describe the desired job, observers read the real one, reconcilers close the gap with savepoints, last-state upgrades or blue/green switches, and the flink-autoscaler module turns busy-time metrics into per-vertex parallelism. You will be able to predict every scaling decision for a Kafka job from its metrics and tune the autoscaler so it neither flaps nor lags.`,
    method: [
      'Run the operator from source against kind with a debugger.',
      'Trace one spec change from controller to new JobGraph.',
      'Recompute autoscaler decisions by hand from exported metrics.',
      'Break upgrades deliberately and read the operator events.',
    ],
    read: [
      ['https://nightlies.apache.org/flink/flink-kubernetes-operator-docs-release-1.16/docs/concepts/architecture/', ''],
      ['https://nightlies.apache.org/flink/flink-kubernetes-operator-docs-release-1.16/docs/internals/controllers/', ''],
      ['https://nightlies.apache.org/flink/flink-kubernetes-operator-docs-release-1.16/docs/custom-resource/overview/', 'FlinkDeployment and FlinkSessionJob'],
      ['https://nightlies.apache.org/flink/flink-kubernetes-operator-docs-release-1.16/docs/custom-resource/reference/', ''],
      ['https://nightlies.apache.org/flink/flink-kubernetes-operator-docs-release-1.16/docs/concepts/lifecycle-management/', ''],
      ['https://nightlies.apache.org/flink/flink-kubernetes-operator-docs-release-1.16/docs/managing/job-management/', 'Upgrade modes: stateless, savepoint, last-state'],
      ['https://nightlies.apache.org/flink/flink-kubernetes-operator-docs-release-1.16/docs/managing/bluegreen-deployments/', ''],
      ['https://nightlies.apache.org/flink/flink-kubernetes-operator-docs-release-1.16/docs/concepts/autoscaling/', ''],
      ['https://nightlies.apache.org/flink/flink-kubernetes-operator-docs-release-1.16/docs/internals/autoscaler/', 'The algorithm, step by step'],
      ['https://nightlies.apache.org/flink/flink-kubernetes-operator-docs-release-1.16/docs/managing/autoscaler/', ''],
      ['https://nightlies.apache.org/flink/flink-kubernetes-operator-docs-release-1.16/docs/managing/autotuning/', ''],
      ['docs/deployment/elastic_scaling/', 'Adaptive scheduler and the rescale API'],
    ],
    code: [
      [OP + 'flink-kubernetes-operator/src/main/java/org/apache/flink/kubernetes/operator/controller/FlinkDeploymentController.java', '<code>reconcile()</code>: the order is observe, validate, reconcile, then patch status. Notice how errors become Kubernetes events and how the reschedule interval is chosen. Compare <code>FlinkSessionJobController.java</code> for the session-job path.'],
      [OP + 'flink-kubernetes-operator/src/main/java/org/apache/flink/kubernetes/operator/reconciler/deployment/AbstractJobReconciler.java', '<code>reconcileSpecChange()</code> and <code>getAvailableUpgradeMode()</code>: how a requested SAVEPOINT or LAST_STATE upgrade is downgraded or blocked when the job is unhealthy or HA metadata is missing. Then <code>ApplicationReconciler.java</code> for the actual deploy and cancel calls, and the <code>UpgradeMode</code> enum plus <code>FlinkDeploymentSpec</code>/<code>JobSpec</code> in <code>flink-kubernetes-operator-api/.../api/spec/</code> for which fields force a full upgrade.'],
      [OP + 'flink-kubernetes-operator/src/main/java/org/apache/flink/kubernetes/operator/observer/deployment/AbstractFlinkDeploymentObserver.java', 'How JobManager deployment status is derived from pods and the REST API; then <code>ApplicationObserver.java</code> and <code>observer/SnapshotObserver.java</code> for job status and savepoint tracking.'],
      [OP + 'flink-autoscaler/src/main/java/org/apache/flink/autoscaler/JobAutoScalerImpl.java', '<code>scale()</code>: the whole loop. It calls <code>ScalingMetricCollector</code> (busy time, records in/out, Kafka lag), <code>ScalingMetricEvaluator</code> (TRUE_PROCESSING_RATE, TARGET_DATA_RATE, catch-up rate), <code>JobVertexScaler</code> (target utilization, scale-down guards, key-group alignment) and <code>ScalingExecutor</code> (apply or skip).'],
      [OP + 'flink-autoscaler/src/main/java/org/apache/flink/autoscaler/JobVertexScaler.java', 'Where a scale factor becomes a parallelism: rounding toward divisors of max parallelism, max scale-up and scale-down factors, and the ineffective-scaling detection. Pair it with <code>config/AutoScalerOptions.java</code> to map every knob.'],
      [OP + 'flink-kubernetes-operator/src/main/java/org/apache/flink/kubernetes/operator/autoscaler/KubernetesScalingRealizer.java', 'How a decision reaches Flink: it writes <code>pipeline.jobvertex-parallelism-overrides</code> and lets the reconciler (or the adaptive scheduler rescale path) apply it. Also <code>flink-autoscaler/src/main/java/org/apache/flink/autoscaler/tuning/MemoryTuning.java</code> for autotuning.'],
      ['flink-runtime/src/main/java/org/apache/flink/runtime/scheduler/adaptive/AdaptiveScheduler.java', 'States <code>Executing</code>, <code>Restarting</code> and <code>DefaultStateTransitionManager</code>: how a changed resource requirement or new slots trigger an in-place rescale with cooldown and stabilization timeouts, without the operator redeploying.'],
      [OP + 'flink-kubernetes-operator/src/main/java/org/apache/flink/kubernetes/operator/controller/FlinkBlueGreenDeploymentController.java', 'The blue/green state machine: a second FlinkDeployment is started from a savepoint and traffic is switched once it is healthy; the handlers live in <code>controller/bluegreen/handlers/</code>.'],
    ],
    ex: [
      ['warm', 'Operator from source', 'Build apache/flink-kubernetes-operator, run <code>FlinkOperator</code> from the IDE against the kind cluster from P19 and apply <code>examples/basic-checkpoint-ha.yaml</code>. Break in <code>FlinkDeploymentController.reconcile()</code> and list the observe and reconcile calls of one cycle.'],
      ['warm', 'Upgrade-mode matrix', 'Change the job jar of a running deployment three times, once per <code>upgradeMode</code>, and record the savepoint or checkpoint used, the downtime and the operator events. Explain each from <code>AbstractJobReconciler.getAvailableUpgradeMode()</code>.'],
      ['deep', 'Recompute the autoscaler', 'Run a Kafka-to-keyed-aggregate job with the autoscaler in <code>scaling.enabled: false</code> (metrics-only) mode while a load generator steps from 20k to 200k events per second. Export the collected metrics, recompute TRUE_PROCESSING_RATE and the target parallelism per vertex by hand, and match them to what <code>ScalingMetricEvaluator</code> and <code>JobVertexScaler</code> logged.'],
      ['deep', 'Last-state upgrade without HA metadata', 'Delete the HA ConfigMaps of a running last-state deployment and trigger an upgrade. Find the guard in the reconciler that stops it, read the event it emits, and document the safe manual recovery path using <code>initialSavepointPath</code>.'],
      ['brutal', 'Kill flapping', 'Build a workload with a 10-minute traffic sine wave and show the autoscaler oscillating. Tune <code>AutoScalerOptions</code> (stabilization, metrics window, utilization bounds, scale-down interval) until it stops, then add a unit test in <code>flink-autoscaler</code> reproducing the flapping metric history with <code>JobVertexScaler</code> and prove your setting fixes it.'],
      ['brutal', 'Blue/green under load', 'Run a <code>FlinkBlueGreenDeployment</code> at 100k events per second with an exactly-once Kafka sink, trigger a version switch, and measure duplicate and missing records in the output topic. Trace the switch through the blue/green state handlers and explain every anomaly.'],
    ],
    check: [
      'In <code>FlinkDeploymentController.reconcile()</code>, what happens to the reconciliation if the observer finds the JobManager deployment missing, and which status field records it?',
      'In <code>JobVertexScaler</code>, how is a computed parallelism adjusted relative to the vertex max parallelism, and why does that matter for key-group balance?',
      'How does <code>ScalingMetricEvaluator</code> compute the target data rate for a source vertex when there is Kafka lag, and which option sets the catch-up duration?',
    ],
    further: [
      ['BLOG', 'A Tale of Two Flink Autoscalers (Netflix)', 'https://netflixtechblog.com/a-tale-of-two-flink-autoscalers-e9f6a1b1492b', 'Moving from an in-house to the open-source autoscaler; 25-45% resource cuts.'],
      ['VIDEO', 'Autoscaling Apache Flink Applications (Robert Metzger)', 'https://www.youtube.com/watch?v=bMUT93--RiU', 'The algorithm from one of the authors.'],
      ['VIDEO', 'Deep Dive into Autoscaling in Apache Flink', 'https://www.youtube.com/watch?v=CausCAYfplw', 'Busy time, true processing rate and scaling decisions.'],
      ['BLOG', 'Kubernetes Operator 1.5.0 release announcement', 'https://flink.apache.org/2023/05/17/apache-flink-kubernetes-operator-1.5.0-release-announcement/', 'The autoscaler stability rework.'],
      ['BLOG', 'Kubernetes Operator 1.7.0 release announcement', 'https://flink.apache.org/2023/11/22/apache-flink-kubernetes-operator-1.7.0-release-announcement/', 'Observed true processing rate and the generic autoscaler module.'],
      ['SOURCE', 'Operator commit: busy-time based source scaling', 'https://apache.googlesource.com/flink-kubernetes-operator/+/ad8b4abf7334c7f196bd5a43f43e6181c9466574%5E%21/', 'A real change to the scaling math, with its diff.'],
      ['FORUM', 'Stack Overflow: autoscaler and Kafka sources, which metrics?', 'https://stackoverflow.com/questions/76786138/flink-autoscaler-and-kafka-sources-what-metrics-does-it-use-to-scale', 'Lag, busy time and partition limits in practice.'],
      ['FORUM', 'Stack Overflow: autoscaler not scaling down TaskManager pods', 'https://stackoverflow.com/questions/79665550/flink-autoscaler-not-scaling-down-task-manger-pods', 'A scale-down failure to reproduce.'],
      ['BLOG', 'Get Running with Apache Flink on Kubernetes, part 2', 'https://www.decodable.co/blog/get-running-with-apache-flink-on-kubernetes-2', 'Savepoint management and HA through the operator.'],
      ['BLOG', 'Flink Kubernetes Operator: what it automates and what it does not', 'https://acemq.com/blogs/flink-kubernetes-operator-what-it-automates-and-what-you-still-run/', 'The operational gaps you still own.'],
      ['BLOG', 'Rescale Flink parallelism safely', 'https://factorhouse.io/resources/flink/troubleshooting/flink-rescale-parallelism/', 'Source and max-parallelism constraints on rescaling.'],
      ['DOCS', 'Cloudera CSA operator: Flink application management', 'https://docs.cloudera.com/csa-operator/1.5/flink-application-management/csa-op-flink-application-management.pdf', 'A vendor walkthrough of the same autoscaler.'],
    ],
  },
  {
    num: '21',
    title: 'Production at 1B+ events: capacity, skew, tuning and observability',
    objective: `Size, configure and debug a Flink job that sustains a billion or more events a day with bursts of millions per second: from capacity math and the parallelism, Kafka partition and max-parallelism triangle, through TaskManager and RocksDB memory, incremental and unaligned checkpoints and S3 entropy, to Prometheus dashboards, flame graphs and a repeatable backpressure triage. You will be able to defend every number in your config.yaml with a measurement.`,
    method: [
      'Do the capacity math on paper before touching a cluster.',
      'Load-test one job until each resource saturates in turn.',
      'Triage backpressure with busy time, then flame graphs.',
      'Change one config key per run and log the effect.',
    ],
    read: [
      ['docs/ops/production_ready/', ''],
      ['docs/ops/state/large_state_tuning/', 'Incremental, unaligned, local recovery, RocksDB memory'],
      ['docs/ops/metrics/', 'busyTimeMsPerSecond, backPressuredTimeMsPerSecond, checkpoint metrics'],
      ['docs/deployment/metric_reporters/', 'Prometheus reporter'],
      ['docs/ops/debugging/flame_graphs/', ''],
      ['docs/ops/debugging/application_profiling/', ''],
      ['docs/ops/debugging/profiler/', ''],
      ['docs/ops/rest_api/', ''],
      ['docs/ops/traces/', 'Checkpoint and recovery spans'],
    ],
    code: [
      ['flink-runtime/src/main/java/org/apache/flink/runtime/state/KeyGroupRangeAssignment.java', '<code>assignKeyToParallelOperator()</code>, <code>computeKeyGroupForKeyHash()</code>, <code>computeDefaultMaxParallelism()</code>: why parallelism should divide max parallelism, why a hot key cannot be split by adding subtasks, and how the default max parallelism is rounded.'],
      ['flink-state-backends/flink-statebackend-rocksdb/src/main/java/org/apache/flink/state/rocksdb/RocksDBMemoryControllerUtils.java', '<code>allocateRocksDBSharedResources()</code> and the write-buffer-manager and block-cache sizing: how managed memory is split between memtables and cache per slot, and why RocksDB can still overshoot it. Options live in <code>RocksDBOptions.java</code> and <code>RocksDBConfigurableOptions.java</code>.'],
      ['flink-core/src/main/java/org/apache/flink/core/fs/EntropyInjector.java', '<code>createEntropyAware()</code> and <code>removeEntropyMarkerIfPresent()</code>: only checkpoint data files get random prefixes, metadata keeps a stable path. The S3 side is <code>flink-filesystems/flink-s3-fs-base/src/main/java/org/apache/flink/fs/s3/common/FlinkS3FileSystem.java</code>.'],
      ['flink-runtime/src/main/java/org/apache/flink/runtime/metrics/groups/TaskIOMetricGroup.java', 'Where <code>busyTimeMsPerSecond</code>, <code>idleTimeMsPerSecond</code> and <code>backPressuredTimeMsPerSecond</code> are registered and fed: the three numbers behind every triage and the autoscaler.'],
      ['flink-runtime/src/main/java/org/apache/flink/runtime/throughput/BufferDebloater.java', '<code>recalculateBufferSize()</code>: how in-flight data is capped by throughput times target latency, which is what keeps aligned checkpoints fast under backpressure.'],
      ['flink-runtime/src/main/java/org/apache/flink/runtime/webmonitor/threadinfo/VertexFlameGraphFactory.java', 'How sampled thread infos become on-CPU and off-CPU flame graphs; sampling is coordinated by <code>ThreadInfoRequestCoordinator.java</code>. Compare the backpressure endpoint in <code>flink-runtime/src/main/java/org/apache/flink/runtime/rest/handler/job/JobVertexBackPressureHandler.java</code>.'],
      ['flink-runtime/src/main/java/org/apache/flink/runtime/checkpoint/CheckpointStatsTracker.java', 'Which per-subtask checkpoint numbers exist (sync, async, alignment, start delay, persisted data) and how they reach the UI and the trace reporter.'],
      ['flink-metrics/flink-metrics-prometheus/src/main/java/org/apache/flink/metrics/prometheus/PrometheusReporter.java', 'How metric names and scope variables become Prometheus labels; the reason cardinality explodes with operator names and how filters help.'],
    ],
    specimen: {
      type: 'commands',
      title: 'Production config · starting point',
      items: [
        ['TaskManager sizing (config.yaml)', `# 4 slots per TM, 16 GiB pods: ~1 slot per vCPU, ~3 GiB managed per slot
taskmanager.numberOfTaskSlots: 4
taskmanager.memory.process.size: 16g        # what the pod limit must equal
taskmanager.memory.managed.fraction: 0.5    # RocksDB lives here; raise for big state
taskmanager.memory.network.fraction: 0.1
taskmanager.memory.network.max: 2g
taskmanager.memory.jvm-overhead.fraction: 0.1  # headroom for RocksDB/glibc overshoot
# parallelism must divide this; never change it after the first savepoint
pipeline.max-parallelism: 1440`],
        ['RocksDB state backend', `state.backend.type: rocksdb
state.backend.rocksdb.memory.managed: true          # bound memtables+cache by managed memory
state.backend.rocksdb.memory.write-buffer-ratio: 0.5
state.backend.rocksdb.memory.high-prio-pool-ratio: 0.1   # index/filter blocks stay cached
state.backend.rocksdb.memory.partitioned-index-filters: true
state.backend.rocksdb.thread.num: 4                 # background flush/compaction
state.backend.rocksdb.checkpoint.transfer.thread.num: 8  # parallel S3 upload/download
state.backend.rocksdb.use-bloom-filter: true        # point lookups on big state
state.backend.rocksdb.metrics.estimate-num-keys: true
state.backend.rocksdb.metrics.compaction-pending: true`],
        ['Checkpoints for large state', `execution.checkpointing.interval: 60s
execution.checkpointing.min-pause: 30s        # guarantees processing time between checkpoints
execution.checkpointing.timeout: 10min
execution.checkpointing.tolerable-failed-checkpoints: 3
execution.checkpointing.incremental: true     # upload only new SST files
execution.checkpointing.unaligned.enabled: true
execution.checkpointing.aligned-checkpoint-timeout: 30s  # start aligned, switch under backpressure
execution.checkpointing.num-retained: 3
execution.checkpointing.file-merging.enabled: true      # fewer small files on S3
execution.state-recovery.from-local: true     # restore from local disk copy when possible
execution.checkpointing.dir: s3://ckpt-bucket/_entropy_/prod/orders-job
s3.entropy.key: _entropy_                     # replaced by random chars for data files only
s3.entropy.length: 4`],
        ['Network buffers and backpressure', `taskmanager.network.memory.buffer-debloat.enabled: true
taskmanager.network.memory.buffer-debloat.target: 1s   # in-flight data ~ 1s of throughput
taskmanager.memory.segment-size: 32kb
# restart with growing backoff instead of hammering Kafka and S3
restart-strategy.type: exponential-delay
restart-strategy.exponential-delay.initial-backoff: 1s
restart-strategy.exponential-delay.max-backoff: 2min`],
        ['Observability: Prometheus, flame graphs, GC', `metrics.reporters: prom
metrics.reporter.prom.factory.class: org.apache.flink.metrics.prometheus.PrometheusReporterFactory
metrics.reporter.prom.port: 9249
metrics.reporter.prom.filter.excludes: "*:*latency*"   # keep label cardinality sane
rest.flamegraph.enabled: true                 # Web UI flame graphs; small overhead
env.java.opts.taskmanager: >-
  -XX:+UseG1GC -XX:MaxGCPauseMillis=200
  -Xlog:gc*:file=/opt/flink/log/gc.log:time,uptime:filecount=5,filesize=20m`],
      ],
    },
    ex: [
      ['warm', 'Capacity math for 1B events a day', 'For 1.2B events per day with a 10x peak-to-average ratio, 1 KB events and a 5-minute 30-day-unique-user window, compute peak events per second, network bytes per second, state size per key group and number of slots at a measured 25k events per second per slot. Pick Kafka partitions, parallelism and <code>pipeline.max-parallelism</code> so that <code>KeyGroupRangeAssignment</code> spreads key groups evenly and justify each number.'],
      ['warm', 'Read the three busy numbers', 'Build a three-operator job with a deliberately slow middle operator, watch <code>busyTimeMsPerSecond</code> and <code>backPressuredTimeMsPerSecond</code> per subtask in Prometheus, and find the bottleneck by the rule "first operator downstream of the backpressured ones that is busy". Confirm the counters in <code>TaskIOMetricGroup</code>.'],
      ['deep', 'Skew, found and fixed', 'Generate a Zipf-distributed key stream where 1% of keys carry 40% of traffic, show one subtask at 100% busy in the UI, then fix it with a two-stage salted aggregation and measure throughput before and after. Explain from <code>KeyGroupRangeAssignment</code> why raising parallelism alone did nothing.'],
      ['deep', 'RocksDB under the microscope', 'Run a 200 GB-state job on RocksDB with the native metrics above on, then vary <code>write-buffer-ratio</code>, block cache share and <code>thread.num</code> one at a time. Plot checkpoint duration, compaction pending and p99 latency per run and correlate each change with the sizing logic in <code>RocksDBMemoryControllerUtils</code>.'],
      ['brutal', 'Million events per second on one laptop-sized cluster', 'Drive a keyed windowed job to its limit with a load generator on kind, then remove bottlenecks one at a time (serialization via flame graph, network via buffer debloating, state via RocksDB tuning, checkpoints via unaligned plus incremental) and keep a run log with the config diff and the sustained throughput for each step. Stop when CPU is the only saturated resource.'],
      ['brutal', 'Checkpoint storm drill', 'With 500 GB of state on MinIO, kill a TaskManager under full load and measure recovery time with and without <code>execution.state-recovery.from-local</code>, with and without entropy injection, and with file merging on and off. Break down each recovery from the trace reporter spans and <code>CheckpointStatsTracker</code> numbers.'],
    ],
    check: [
      'In <code>KeyGroupRangeAssignment.computeDefaultMaxParallelism()</code>, how is the default derived from the operator parallelism, and what are its lower and upper bounds?',
      'In <code>EntropyInjector</code>, which write option decides whether the entropy key is replaced or removed, and why must checkpoint metadata never get entropy?',
      'In <code>BufferDebloater.recalculateBufferSize()</code>, which inputs determine the new buffer size, and what prevents it from changing on every small throughput fluctuation?',
    ],
    further: [
      ['BLOG', 'How Alibaba uses Apache Flink in production', 'https://factorhouse.io/resources/flink/use-cases/alibaba/', 'Over a trillion events a day; 4 billion records per second at the Double 11 peak.'],
      ['VIDEO', 'Building a metric platform with Flink at Netflix scale (Abhay Amin)', 'https://www.youtube.com/watch?v=AUreuwzU4nA', '260 billion events a day with terabytes of RocksDB state.'],
      ['BLOG', 'Eliminating data skew in Flink (Rippling)', 'https://www.rippling.com/blog/eliminating-data-skew-in-flink', 'Hot-subtask fix: 27% faster and $1M a year saved.'],
      ['BLOG', '7 tips for optimizing Apache Flink applications (Shopify)', 'https://shopify.engineering/optimizing-apache-flink-applications-tips', 'Large stateful job tuning lessons.'],
      ['BLOG', 'Using RocksDB state backend in Apache Flink: when and how', 'https://flink.apache.org/2021/01/18/using-rocksdb-state-backend-in-apache-flink-when-and-how/', 'Memory model and troubleshooting by the committers.'],
      ['BLOG', 'Real-time exactly-once ad event processing (Uber)', 'https://www.uber.com/us/en/blog/real-time-exactly-once-ad-event-processing/', 'Checkpoint interval tied to two-phase commit at scale.'],
      ['BLOG', 'Real-time experiment analytics at Pinterest using Flink', 'https://medium.com/pinterest-engineering/real-time-experiment-analytics-at-pinterest-using-apache-flink-841c8df98dc2', 'Incremental RocksDB checkpoints in a high-volume pipeline.'],
      ['REDDIT', 'r/RedditEng: scaling our Flink ad event validation pipeline', 'https://www.reddit.com/r/RedditEng/comments/1ijcfge/scaling_our_apache_flink_powered_realtime_ad/', 'Backpressure from external lookups and how they fixed it.'],
      ['PAPER', 'StreamShield: a production-proven resiliency solution for Apache Flink', 'https://arxiv.org/html/2602.03189v1', 'Resiliency techniques from a very large Flink deployment.'],
      ['DOCS', 'Data skew (Amazon Managed Service for Apache Flink)', 'https://docs.aws.amazon.com/managed-flink/latest/java/troubleshooting-data-skew.html', 'How state skew slows checkpoints and how to spot it.'],
      ['BLOG', 'Apache Flink best practices: Flink Forward lessons learned', 'https://www.waitingforcode.com/apache-flink/apache-flink-best-practices-flink-forward-lessons-learned/read', 'Condensed talk notes on skew and backpressure patterns.'],
      ['BLOG', 'Flink backpressure and the bottleneck operator', 'https://factorhouse.io/resources/flink/troubleshooting/flink-backpressure-bottleneck/', 'A triage flow matching the warm exercise.'],
    ],
  },
  {
    num: '22',
    title: 'Day-2 operations: savepoints, upgrades, state evolution and recovery',
    objective: `Keep a stateful job alive across code changes, Flink upgrades and disasters: how savepoints are written in canonical and native formats, how operator UIDs map state to a new graph, how serializer snapshots decide schema compatibility, and how the State Processor API reads and rewrites state offline. You will be able to plan and rehearse a 1.x to 2.x migration and a region-loss restore without losing Kafka offsets.`,
    method: [
      'Take canonical and native savepoints and diff their files.',
      'Change the job graph and predict which state survives.',
      'Rewrite one operator\'s state with the State Processor API.',
      'Rehearse a full restore into a new cluster from S3.',
    ],
    read: [
      ['docs/ops/state/savepoints/', ''],
      ['docs/ops/state/checkpoints_vs_savepoints/', ''],
      ['docs/ops/upgrading/', 'UIDs, compatibility tables, Flink version upgrades'],
      ['docs/libs/state_processor_api/', ''],
      ['docs/dev/datastream/fault-tolerance/state_migration/', ''],
      ['docs/deployment/advanced/historyserver/', ''],
      ['docs/deployment/advanced/failure_enrichers/', ''],
      ['docs/deployment/advanced/job_status_listener/', ''],
      ['release-notes/flink-2.0/', 'Removed APIs and state compatibility for the 2.x jump'],
      ['release-notes/flink-2.3/', ''],
    ],
    code: [
      ['flink-runtime/src/main/java/org/apache/flink/runtime/checkpoint/Checkpoints.java', '<code>loadCheckpointMetadata()</code> and <code>storeCheckpointMetadata()</code>: the _metadata file is the only thing that ties a savepoint together; versioned serializers are dispatched through <code>metadata/MetadataSerializers.java</code> and the current one is <code>MetadataV5Serializer.java</code>.'],
      ['flink-core/src/main/java/org/apache/flink/core/execution/SavepointFormatType.java', 'CANONICAL vs NATIVE: canonical is backend-independent and slow; native is the backend\'s own files (RocksDB SSTs), fast but tied to the backend. Follow the type into the snapshot strategy to see where the paths diverge.'],
      ['flink-runtime/src/main/java/org/apache/flink/streaming/api/graph/StreamGraphHasherV2.java', '<code>generateDeterministicHash()</code> and the user-hash path: what an operator ID becomes when you set <code>uid()</code> and when you do not, and why a chaining change silently renames state.'],
      ['flink-runtime/src/main/java/org/apache/flink/runtime/checkpoint/StateAssignmentOperation.java', '<code>assignStates()</code> and <code>checkStateMappingCompleteness()</code>: where restore fails on unmatched state unless <code>allowNonRestoredState</code> is set, and how operator state is redistributed on rescale.'],
      ['flink-libraries/flink-state-processing-api/src/main/java/org/apache/flink/state/api/SavepointReader.java', '<code>read()</code>, <code>readListState()</code>, <code>readKeyedState()</code>: reading state as a DataStream. Then <code>SavepointWriter.java</code> (<code>fromExistingSavepoint()</code>, <code>withOperator()</code>, <code>removeOperator()</code>) and <code>OperatorTransformation.bootstrapWith()</code> for writing.'],
      ['flink-runtime-web/src/main/java/org/apache/flink/runtime/webmonitor/history/HistoryServerArchiveFetcher.java', 'How archived jobs are pulled from <code>jobmanager.archive.fs.dir</code> and turned into static JSON for <code>HistoryServer</code>, the only place a finished job\'s checkpoint history survives a cluster teardown.'],
    ],
    ex: [
      ['warm', 'Canonical vs native, byte for byte', 'Take a canonical and a native savepoint of the same RocksDB job and compare file counts, sizes and time to complete. Open both <code>_metadata</code> files with <code>Checkpoints.loadCheckpointMetadata()</code> in a small program and print the state handle types per operator.'],
      ['warm', 'The missing uid', 'Run a job without <code>uid()</code> on a stateful operator, take a savepoint, insert a <code>map()</code> before it and restore. Explain the failure from <code>StreamGraphHasherV2</code> and <code>StateAssignmentOperation.checkStateMappingCompleteness()</code>, then fix it with <code>setUidHash()</code> instead of losing the state.'],
      ['deep', 'Schema evolution on Avro and POJO state', 'Add and remove fields on a POJO and an Avro type held in keyed state across savepoints, and log the compatibility result for each step. Find which <code>TypeSerializerSnapshot.resolveSchemaCompatibility()</code> implementation decided it and where a Kryo-serialized type makes evolution impossible.'],
      ['deep', 'Kafka offsets on restore', 'Restore a Kafka job from a savepoint after changing the topic list and the consumer group, and record which offsets it starts from. Read the source split state with <code>SavepointReader</code>, then write a corrected offset state with <code>SavepointWriter</code> and prove the job resumes exactly there.'],
      ['brutal', '1.20 to 2.x migration rehearsal', 'Take a 1.20 job using the legacy <code>SourceFunction</code>, Scala API and heap state, and plan its move to 2.3 using the 2.0 release notes: rewrite sources, convert state with the State Processor API where formats changed, and restore. Deliver a runbook and a diff of state sizes and key counts before and after.'],
      ['brutal', 'Region loss drill', 'Delete the whole Kubernetes cluster from P19 while the job runs, then recreate everything from S3 alone: find the latest retained checkpoint without HA metadata, restore with <code>execution.state-recovery.path</code>, and verify end-to-end exactly-once on the output topic. Write down the recovery point and recovery time you actually achieved.'],
    ],
    check: [
      'In <code>StreamGraphHasherV2</code>, which inputs go into the hash of an operator without a uid, and why does adding an upstream operator change it?',
      'In <code>StateAssignmentOperation</code>, what exactly happens to state of an operator ID that no longer exists when <code>allowNonRestoredState</code> is false, and when it is true?',
      'In <code>Checkpoints.loadCheckpointMetadata()</code>, how is the metadata version detected, and which serializer reads a savepoint written by an older Flink release?',
    ],
    further: [
      ['BLOG', 'The savepoint that grew until it killed itself (Ververica)', 'https://www.ververica.com/developers/the-savepoint-that-grew-until-it-killed-itself-reproducing-a-kafka-connector-migration-oom', 'A Kafka connector migration that bloated state until OOM.'],
      ['BLOG', 'Flink savepoint upgrades and failed restores', 'https://factorhouse.io/resources/flink/troubleshooting/flink-savepoint-upgrade/', 'Why restores fail and the uid rules that prevent it.'],
      ['BLOG', 'State Unlocked: interacting with state in Apache Flink', 'https://flink.apache.org/2020/01/29/state-unlocked-interacting-with-state-in-apache-flink/', 'The State Processor API introduced by its authors.'],
      ['BLOG', 'How to read Kafka source offsets with the State Processor API', 'https://www.deltastream.io/blogs/how-to-read-kafka-source-offsets-with-flinks-state-processor-api/', 'The basis of the Kafka offsets exercise.'],
      ['FORUM', 'Stack Overflow: restoring from checkpoint after changing the Kafka topic', 'https://stackoverflow.com/questions/72870074/apache-flink-restoring-state-from-checkpoint-with-changes-kafka-topic', 'Surprising offset behaviour on restore.'],
      ['FORUM', 'Stack Overflow: job state compatibility after resuming from savepoint', 'https://stackoverflow.com/questions/79414911/apache-flink-job-state-compatibility-after-resuming-it-from-savepoint', 'What changes break state and what does not.'],
      ['DOCS', 'State compatibility guide for Flink 2.2 upgrades (AWS)', 'https://docs.aws.amazon.com/managed-flink/latest/java/state-compatibility.html', 'A managed service\'s checklist for the 2.x upgrade.'],
      ['BLOG', 'Embracing the future with Apache Flink 2.0 (Ververica)', 'https://www.ververica.com/blog/embracing-the-future-apache-flink-2-0', 'What 2.0 removed and why upgrades need planning.'],
      ['BLOG', 'Making sense of Flink state migration with Scala and Avro', 'https://medium.com/wbaa/making-sense-of-apache-flink-state-migration-with-scala-and-avro-69091c232646', 'Schema evolution pitfalls with real types.'],
      ['REPO', 'segmentio/flink-state-management', 'https://github.com/segmentio/flink-state-management', 'A playground for savepoint and state changes.'],
      ['COURSE', 'Hands-on: state migration with savepoints', 'https://apxml.com/courses/real-time-data-pipelines-kafka-flink/chapter-3-flink-state-management-checkpointing/hands-on-state-migration-savepoints', 'A guided lab on reading and rewriting state.'],
      ['BLOG', 'Flink restart strategies: stop letting your job loop forever', 'https://medium.com/towards-data-engineering/flink-restart-strategies-stop-letting-your-job-loop-forever-597122d6b35b', 'Restart policy and uid hygiene for operations.'],
    ],
  },
  {
    num: '25',
    title: 'Beyond: disaggregated state, async state, AI in SQL and contributing',
    objective: `Study where Flink 2.x is going: ForSt keeps state on remote storage and the async state API (the FLIP-423 family) hides its latency, materialized tables turn pipelines into declarations, ML_PREDICT puts model inference in SQL, and lineage exposes the graph to catalogs. Then turn reading into contributing through FLIPs, JIRA, pull requests and the dev list, and place Flink against RisingWave, Arroyo, Kafka Streams and Spark.`,
    method: [
      'Run the same job on RocksDB and ForSt over MinIO.',
      'Trace one async state request through the execution controller.',
      'Read one FLIP end to end with its JIRA and PRs.',
      'Port one job to a rival engine and compare honestly.',
    ],
    read: [
      ['docs/ops/state/disaggregated_state/', ''],
      ['docs/dev/datastream/fault-tolerance/state_v2/', ''],
      ['docs/sql/materialized-table/overview/', ''],
      ['docs/sql/materialized-table/quickstart/', ''],
      ['docs/sql/materialized-table/statements/', ''],
      ['docs/sql/reference/queries/model-inference/', ''],
      ['docs/sql/reference/queries/vector-search/', ''],
      ['docs/connectors/models/openai/', ''],
      ['docs/internals/data_lineage/', ''],
    ],
    code: [
      ['flink-state-backends/flink-statebackend-forst/src/main/java/org/apache/flink/state/forst/ForStStateBackend.java', 'How ForSt is configured with a remote working directory and a local cache; then <code>ForStKeyedStateBackend.java</code> for async state requests and <code>sync/ForStSyncKeyedStateBackend.java</code> for the classic synchronous path.'],
      ['flink-state-backends/flink-statebackend-forst/src/main/java/org/apache/flink/state/forst/fs/ForStFlinkFileSystem.java', 'The file system shim that lets the LSM tree write SSTs straight to DFS with a local cache, which is why checkpoints become near metadata-only. Pair with <code>ForStResourceContainer.java</code> for the cache and memory wiring.'],
      ['flink-runtime/src/main/java/org/apache/flink/runtime/asyncprocessing/AsyncExecutionController.java', 'The heart of FLIP-425: records are admitted per key in order, state requests are buffered and batched, and callbacks run back on the mailbox thread. Notice the in-flight limit and how a checkpoint drains outstanding requests. Compare <code>StateExecutionController.java</code>.'],
      ['flink-table/flink-table-runtime/src/main/java/org/apache/flink/table/runtime/operators/ml/AsyncMLPredictRunner.java', 'How ML_PREDICT calls a model asynchronously; follow it back to <code>flink-table/flink-table-planner/src/main/java/org/apache/flink/table/planner/plan/nodes/exec/stream/StreamExecMLPredictTableFunction.java</code> and the <code>ModelProvider</code> interface in <code>flink-table/flink-table-common/src/main/java/org/apache/flink/table/ml/ModelProvider.java</code>.'],
      ['flink-runtime/src/main/java/org/apache/flink/streaming/api/lineage/LineageGraph.java', 'The lineage contract (<code>LineageGraph</code>, <code>LineageVertex</code>, <code>DefaultLineageGraph</code>) and how the planner fills it for SQL jobs in <code>flink-table/flink-table-planner/src/main/java/org/apache/flink/table/planner/lineage/TableLineageUtils.java</code>.'],
      ['flink-table/flink-sql-gateway-api/src/main/java/org/apache/flink/table/gateway/api/SqlGatewayService.java', 'Materialized tables are driven through the SQL Gateway: follow the refresh and freshness handling from this interface into its implementation to see how continuous and full refresh modes become jobs or workflows.'],
    ],
    ex: [
      ['warm', 'ForSt vs RocksDB', 'Run the disaggregated-state quick start (<code>state.backend.type: forst</code>, incremental checkpoints to MinIO) and the same job on RocksDB. Compare checkpoint duration, local disk use and restore time after killing a TaskManager.'],
      ['warm', 'A materialized table pipeline', 'Build a two-level pipeline of materialized tables over a Kafka source with the SQL Gateway, change the freshness, and record which jobs or workflows the gateway creates for continuous and full refresh modes.'],
      ['deep', 'One async state request, traced', 'Port a keyed counter to the State V2 API and break in <code>AsyncExecutionController</code> as records arrive. Record when a record is blocked by an in-flight key, when requests are batched to ForSt and when callbacks run, then explain the ordering guarantee per key.'],
      ['deep', 'Model inference in SQL', 'Register a model backed by a local OpenAI-compatible server, run ML_PREDICT over a Kafka stream, and measure throughput as you change async capacity and timeouts. Trace a request through <code>AsyncMLPredictRunner</code> and explain what happens to ordering and retries.'],
      ['brutal', 'Your first upstream change', 'Pick an open FLINK JIRA ticket labelled starter in a module you studied, discuss the approach on the ticket, implement it with a test, and open a pull request that follows the contribution guide and passes CI. Keep the review thread as your artifact.'],
      ['brutal', 'Same job, four engines', 'Implement one keyed, windowed Kafka job in Flink, Kafka Streams, Spark Structured Streaming and RisingWave or Arroyo, then run each at the same input rate on the same hardware. Compare sustained throughput, p99 latency, recovery after a killed worker and state size, and explain each gap from the engines\' state and checkpoint designs.'],
    ],
    check: [
      'In <code>AsyncExecutionController</code>, what happens to a record whose key already has an in-flight state request, and where is it parked?',
      'How does ForSt make a checkpoint cheaper than RocksDB incremental checkpoints, and which files still have to be uploaded at checkpoint time?',
      'In the ML_PREDICT runtime, how are model calls made non-blocking for the task thread, and what option bounds the number of concurrent requests?',
    ],
    further: [
      ['PAPER', 'Disaggregated State Management in Apache Flink 2.0 (VLDB 2025)', 'https://www.vldb.org/pvldb/vol18/p4846-mei.pdf', 'ForSt, the async execution model and Nexmark results.'],
      ['ISSUE', 'FLINK-34984: FLIP-423 Disaggregated State Storage and Management', 'https://issues.apache.org/jira/browse/FLINK-34984', 'The umbrella ticket for the whole FLIP family.'],
      ['VIDEO', 'Disaggregated state in Flink 2.x (Current 2024)', 'https://www.youtube.com/watch?v=efN9-lnkm-w', 'The architecture explained by the Alibaba team.'],
      ['REDDIT', 'r/apacheflink: has anyone tried Flink 2.0 disaggregated state?', 'https://www.reddit.com/r/apacheflink/comments/1l1mo1y/has_anyone_tried_flink_20_disaggregated_state/', 'Early adopters on huge key spaces.'],
      ['BLOG', 'Flink state management: from core primitives to incremental computation', 'https://www.alibabacloud.com/blog/602503', 'Where ForSt and async state are heading next.'],
      ['BLOG', 'Apache Flink 2.1.0 release: real-time data plus AI', 'https://flink.apache.org/2025/07/31/apache-flink-2.1.0-ushers-in-a-new-era-of-unified-real-time-data--ai-with-comprehensive-upgrades/', 'Model DDL and ML_PREDICT arrive.'],
      ['FORUM', 'dev@flink: [DISCUSS] FLIP-435 materialized tables', 'https://lists.apache.org/thread/sqvg7otmb8o3sg2y9vwtkbkrl4vgrj1r', 'How a FLIP is argued on the dev list.'],
      ['BLOG', 'Materialized Tables in Apache Flink (Robin Moffatt)', 'https://rmoff.net/2026/04/28/materialized-tables-in-apache-flink/', 'A hands-on walkthrough of the feature.'],
      ['SOURCE', 'OSSIP: index of Flink Improvement Proposals', 'https://ossip.dev/flink.html', 'Every FLIP with votes, state and JIRA links.'],
      ['DOCS', 'Contribute Code (Apache Flink)', 'https://flink.apache.org/how-to-contribute/contribute-code/', 'JIRA consensus first, then the pull request.'],
      ['HN', 'RisingWave: an open-source stream processing and management platform', 'https://news.ycombinator.com/item?id=44569367', 'Practitioners comparing RisingWave, Flink and Kafka Streams.'],
      ['HN', 'Overlap of Materialize, Flink SQL and Arroyo', 'https://news.ycombinator.com/item?id=37969888', 'Builders on where each engine fits.'],
      ['BLOG', 'RisingWave vs. Apache Flink', 'https://docs.risingwave.com/reference/risingwave-flink-comparison', 'The rival\'s own framing; read it critically.'],
      ['BLOG', 'Flink vs Kafka Streams vs Spark Structured Streaming (Onehouse)', 'https://www.onehouse.ai/blog/apache-spark-structured-streaming-vs-apache-flink-vs-apache-kafka-streams-comparing-stream-processing-engines', 'A feature-by-feature comparison for the brutal exercise.'],
    ],
  },
];

export const searched = [
  ['YouTube', 'Flink native Kubernetes talks, autoscaling talks, Netflix scale, disaggregated state at Current', 6],
  ['Hacker News', 'Flink vs RisingWave / Arroyo / Kafka Streams threads', 2],
  ['Reddit', 'r/apacheflink and r/RedditEng on disaggregated state and scaling Flink pipelines', 2],
  ['X', 'not searched within the call budget', 0],
  ['GitHub', 'flink-kubernetes-operator tree, operator commits, state-management playgrounds', 2],
  ['FLIPs & JIRA', 'FLIP-144 K8s HA, FLIP-423 disaggregated state, FLIP-435 materialized tables, FLIP index', 4],
  ['University courses', 'hands-on savepoint and state migration labs', 1],
  ['Blogs', 'Flink K8s HA, autoscaler, 1B+ events case studies (Alibaba, Netflix, Uber, Rippling, Shopify, Pinterest), savepoint migrations, engine comparisons', 34],
  ['Papers', 'VLDB 2025 disaggregated state, StreamShield resiliency', 2],
  ['Books', 'not searched within the call budget', 0],
  ['Mailing lists', 'dev@flink FLIP-435 discussion; Stack Overflow threads on HA, autoscaler, savepoints, Kerberos', 6],
];
