# Task/project feature quick start

Follow the [developer setup](../../docs/process/dev_environment_setup.md) and
[testing guide](../../TESTING.md). From `calendar-todo-app`, build the Docker verification
image, then run `bash docker/verify.sh` in it. Use a disposable data home for native work.

For an interactive demonstration, create projects A and B, create a task in A, add it
to B with a different mapped status, complete only A, and restart. Confirm B remains
independent and project percentages reflect each membership. Follow the
[user guide](../../docs/user/task_projects.md) for copy/select/create, defaults and deletion.
