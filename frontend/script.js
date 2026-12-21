'use strict';

// =========================
// 1. Configuration & State
// =========================
const API_BASE = 'http://localhost:5000';
const STORAGE_USER_KEY = 'taskflow_active_user_id';

const STATUS_LABELS = {
  todo: 'To Do',
  in_progress: 'In Progress',
  in_review: 'In Review',
  done: 'Done',
};

const PRIORITY_LABELS = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
};

const state = {
  activeUserId: loadStoredUserId(),
  projects: [],
  tasks: [],
  notifications: [],
  activeCommentsTaskId: null,
  activeComments: [],
  filters: {
    projectId: '',
    status: '',
    priority: '',
  },
};

// =========================
// 2. DOM References
// =========================
const el = {
  socketDot: document.getElementById('socketDot'),
  socketText: document.getElementById('socketText'),
  userSwitcherForm: document.getElementById('userSwitcherForm'),
  activeUserIdInput: document.getElementById('activeUserIdInput'),
  toggleNotificationsBtn: document.getElementById('toggleNotificationsBtn'),
  unreadBadge: document.getElementById('unreadBadge'),

  statProjects: document.getElementById('statProjects'),
  statTasks: document.getElementById('statTasks'),
  statInProgress: document.getElementById('statInProgress'),
  statDone: document.getElementById('statDone'),

  toggleProjectFormBtn: document.getElementById('toggleProjectFormBtn'),
  clearProjectFilterBtn: document.getElementById('clearProjectFilterBtn'),
  projectForm: document.getElementById('projectForm'),
  projectName: document.getElementById('projectName'),
  projectDescription: document.getElementById('projectDescription'),
  projectOwnerHint: document.getElementById('projectOwnerHint'),
  cancelProjectFormBtn: document.getElementById('cancelProjectFormBtn'),
  saveProjectBtn: document.getElementById('saveProjectBtn'),
  projectsList: document.getElementById('projectsList'),
  projectsEmpty: document.getElementById('projectsEmpty'),

  tasksFilterLabel: document.getElementById('tasksFilterLabel'),
  openCreateTaskBtn: document.getElementById('openCreateTaskBtn'),
  filterProject: document.getElementById('filterProject'),
  filterStatus: document.getElementById('filterStatus'),
  filterPriority: document.getElementById('filterPriority'),
  resetTaskFiltersBtn: document.getElementById('resetTaskFiltersBtn'),
  tasksList: document.getElementById('tasksList'),
  tasksEmpty: document.getElementById('tasksEmpty'),

  taskModal: document.getElementById('taskModal'),
  taskModalTitle: document.getElementById('taskModalTitle'),
  closeTaskModalBtn: document.getElementById('closeTaskModalBtn'),
  cancelTaskModalBtn: document.getElementById('cancelTaskModalBtn'),
  taskForm: document.getElementById('taskForm'),
  taskIdInput: document.getElementById('taskIdInput'),
  taskProjectInput: document.getElementById('taskProjectInput'),
  taskTitleInput: document.getElementById('taskTitleInput'),
  taskDescriptionInput: document.getElementById('taskDescriptionInput'),
  taskStatusInput: document.getElementById('taskStatusInput'),
  taskPriorityInput: document.getElementById('taskPriorityInput'),
  taskAssigneeInput: document.getElementById('taskAssigneeInput'),
  taskDueDateInput: document.getElementById('taskDueDateInput'),
  saveTaskBtn: document.getElementById('saveTaskBtn'),

  commentsModal: document.getElementById('commentsModal'),
  commentsModalTitle: document.getElementById('commentsModalTitle'),
  commentsTaskMeta: document.getElementById('commentsTaskMeta'),
  closeCommentsModalBtn: document.getElementById('closeCommentsModalBtn'),
  commentsList: document.getElementById('commentsList'),
  commentsEmpty: document.getElementById('commentsEmpty'),
  commentForm: document.getElementById('commentForm'),
  commentTextInput: document.getElementById('commentTextInput'),
  commentAuthorHint: document.getElementById('commentAuthorHint'),
  saveCommentBtn: document.getElementById('saveCommentBtn'),

  notificationsBackdrop: document.getElementById('notificationsBackdrop'),
  notificationsPanel: document.getElementById('notificationsPanel'),
  notificationsUserLabel: document.getElementById('notificationsUserLabel'),
  refreshNotificationsBtn: document.getElementById('refreshNotificationsBtn'),
  closeNotificationsBtn: document.getElementById('closeNotificationsBtn'),
  notificationsList: document.getElementById('notificationsList'),
  notificationsEmpty: document.getElementById('notificationsEmpty'),

  toastContainer: document.getElementById('toastContainer'),
};

// =========================
// 3. Helper Utilities
// =========================
function loadStoredUserId() {
  try {
    const raw = localStorage.getItem(STORAGE_USER_KEY);
    const num = Number(raw);
    if (Number.isInteger(num) && num > 0) {
      return num;
    }
  } catch (_err) {
    // Ignore storage access issues
  }
  return 1;
}

function saveStoredUserId(userId) {
  try {
    localStorage.setItem(STORAGE_USER_KEY, String(userId));
  } catch (_err) {
    // Ignore storage access issues
  }
}

function formatDateOnly(value) {
  if (!value) return '';
  return String(value).slice(0, 10);
}

function formatDateTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function createElement(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function showToast(message, type = 'info') {
  const toast = createElement('div', `toast ${type}`, message);
  el.toastContainer.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 3500);
}

function syncUserHints() {
  el.activeUserIdInput.value = String(state.activeUserId);
  el.projectOwnerHint.textContent = `Owner User ID: ${state.activeUserId}`;
  el.commentAuthorHint.textContent = `Posting as User ID: ${state.activeUserId}`;
  el.notificationsUserLabel.textContent = `User ID: ${state.activeUserId}`;
}

function upsertById(list, item, idKey, prepend = false) {
  const index = list.findIndex((entry) => Number(entry[idKey]) === Number(item[idKey]));
  if (index >= 0) {
    list[index] = item;
  } else if (prepend) {
    list.unshift(item);
  } else {
    list.push(item);
  }
}

// =========================
// 4. API Request Wrapper
// =========================
async function apiRequest(path, options = {}) {
  const config = {
    method: options.method || 'GET',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  };

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, config);
  } catch (_err) {
    throw new Error('Cannot reach TaskFlow API at http://localhost:5000. Make sure the backend server is running.');
  }

  let data = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await response.json();
  }

  if (!response.ok) {
    const errorMessage = (data && data.error) || `Request failed (HTTP ${response.status})`;
    throw new Error(errorMessage);
  }

  return data;
}

// =========================
// 5. Data Loaders
// =========================
async function loadProjects() {
  try {
    const projects = await apiRequest('/api/projects');
    state.projects = Array.isArray(projects) ? projects : [];
    renderAll();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function loadTasks() {
  try {
    const tasks = await apiRequest('/api/tasks');
    state.tasks = Array.isArray(tasks) ? tasks : [];
    renderAll();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function loadComments(taskId) {
  try {
    const comments = await apiRequest(`/api/comments/task/${taskId}`);
    if (Number(state.activeCommentsTaskId) !== Number(taskId)) {
      return;
    }
    state.activeComments = Array.isArray(comments) ? comments : [];
    renderComments();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function loadNotifications() {
  try {
    const notifications = await apiRequest(`/api/notifications/${state.activeUserId}`);
    state.notifications = Array.isArray(notifications) ? notifications : [];
    renderNotifications();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// =========================
// 6. Render Functions
// =========================
function renderAll() {
  renderStats();
  renderProjectSelectOptions();
  renderProjects();
  renderTasks();
  renderNotifications();
}

function renderStats() {
  const totalProjects = state.projects.length;
  const totalTasks = state.tasks.length;
  const inProgress = state.tasks.filter((t) => t.status === 'in_progress').length;
  const done = state.tasks.filter((t) => t.status === 'done').length;

  el.statProjects.textContent = String(totalProjects);
  el.statTasks.textContent = String(totalTasks);
  el.statInProgress.textContent = String(inProgress);
  el.statDone.textContent = String(done);
}

function renderProjectSelectOptions() {
  const previousFilterValue = state.filters.projectId;
  const previousTaskModalValue = el.taskProjectInput.value;

  el.filterProject.replaceChildren();
  el.filterProject.appendChild(createElement('option', '', 'All Projects'));
  el.filterProject.lastChild.value = '';

  el.taskProjectInput.replaceChildren();
  if (state.projects.length === 0) {
    const emptyOpt = createElement('option', '', 'Create a project first');
    emptyOpt.value = '';
    el.taskProjectInput.appendChild(emptyOpt);
  }

  for (const project of state.projects) {
    const idStr = String(project.project_id);

    const filterOpt = createElement('option', '', project.project_name);
    filterOpt.value = idStr;
    el.filterProject.appendChild(filterOpt);

    const modalOpt = createElement('option', '', project.project_name);
    modalOpt.value = idStr;
    el.taskProjectInput.appendChild(modalOpt);
  }

  el.filterProject.value = state.projects.some((p) => String(p.project_id) === previousFilterValue)
    ? previousFilterValue
    : '';

  if (state.projects.some((p) => String(p.project_id) === previousTaskModalValue)) {
    el.taskProjectInput.value = previousTaskModalValue;
  } else if (state.projects.length > 0) {
    el.taskProjectInput.value = String(state.projects[0].project_id);
  }
}

function renderProjects() {
  el.projectsList.replaceChildren();

  const hasFilter = Boolean(state.filters.projectId);
  el.clearProjectFilterBtn.classList.toggle('hidden', !hasFilter);

  if (state.projects.length === 0) {
    el.projectsEmpty.classList.remove('hidden');
    return;
  }
  el.projectsEmpty.classList.add('hidden');

  for (const project of state.projects) {
    const isActive = String(project.project_id) === state.filters.projectId;
    const taskCount = state.tasks.filter(
      (task) => Number(task.project_id) === Number(project.project_id)
    ).length;

    const card = createElement('article', `project-card${isActive ? ' active' : ''}`);
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');
    card.setAttribute('aria-pressed', String(isActive));

    const header = createElement('div', 'project-card-header');
    header.appendChild(createElement('h3', 'project-card-title', project.project_name));
    header.appendChild(
      createElement('span', 'project-task-pill', `${taskCount} ${taskCount === 1 ? 'task' : 'tasks'}`)
    );

    const desc = createElement(
      'p',
      'project-card-desc',
      project.description || 'No description provided.'
    );

    const meta = createElement('div', 'project-card-meta');
    const ownerLabel = project.owner_username
      ? `Owner: ${project.owner_username}`
      : `Owner ID: ${project.owner_id}`;
    meta.appendChild(createElement('span', '', ownerLabel));
    meta.appendChild(createElement('span', '', formatDateOnly(project.created_at)));

    card.append(header, desc, meta);

    const selectProject = () => {
      state.filters.projectId = isActive ? '' : String(project.project_id);
      el.filterProject.value = state.filters.projectId;
      renderProjects();
      renderTasks();
    };

    card.addEventListener('click', selectProject);
    card.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        selectProject();
      }
    });

    el.projectsList.appendChild(card);
  }
}

function getFilteredTasks() {
  return state.tasks.filter((task) => {
    if (state.filters.projectId && String(task.project_id) !== state.filters.projectId) {
      return false;
    }
    if (state.filters.status && task.status !== state.filters.status) {
      return false;
    }
    if (state.filters.priority && task.priority !== state.filters.priority) {
      return false;
    }
    return true;
  });
}

function renderTasks() {
  el.tasksList.replaceChildren();

  const selectedProject = state.projects.find(
    (p) => String(p.project_id) === state.filters.projectId
  );
  el.tasksFilterLabel.textContent = selectedProject
    ? `Showing tasks for "${selectedProject.project_name}".`
    : 'Showing tasks across all projects.';

  const filteredTasks = getFilteredTasks();
  if (filteredTasks.length === 0) {
    el.tasksEmpty.classList.remove('hidden');
    return;
  }
  el.tasksEmpty.classList.add('hidden');

  for (const task of filteredTasks) {
    const card = createElement('article', 'task-card');

    const main = createElement('div', 'task-main');
    const titleRow = createElement('div', 'task-title-row');
    titleRow.appendChild(createElement('h3', 'task-title', task.title));

    const statusBadge = createElement(
      'span',
      `badge status-${task.status}`,
      STATUS_LABELS[task.status] || task.status
    );
    const priorityBadge = createElement(
      'span',
      `badge priority-${task.priority}`,
      PRIORITY_LABELS[task.priority] || task.priority
    );
    titleRow.append(statusBadge, priorityBadge);
    main.appendChild(titleRow);

    if (task.description) {
      main.appendChild(createElement('p', 'task-description', task.description));
    }

    const meta = createElement('div', 'task-meta');
    meta.appendChild(createElement('span', '', `Project: ${task.project_name || `#${task.project_id}`}`));

    const assigneeText = task.assigned_username
      ? `Assignee: ${task.assigned_username}`
      : task.assigned_to
        ? `Assignee ID: ${task.assigned_to}`
        : 'Unassigned';
    meta.appendChild(createElement('span', '', assigneeText));

    const dueDateStr = formatDateOnly(task.due_date);
    if (dueDateStr) {
      meta.appendChild(createElement('span', '', `Due: ${dueDateStr}`));
    }
    main.appendChild(meta);

    const actions = createElement('div', 'task-actions');

    const editBtn = createElement('button', 'btn btn-secondary btn-sm', 'Edit');
    editBtn.type = 'button';
    editBtn.addEventListener('click', () => openTaskModal(task));

    const commentsBtn = createElement('button', 'btn btn-secondary btn-sm', 'Comments');
    commentsBtn.type = 'button';
    commentsBtn.addEventListener('click', () => openCommentsModal(task));

    const deleteBtn = createElement('button', 'btn btn-danger-outline btn-sm', 'Delete');
    deleteBtn.type = 'button';
    deleteBtn.addEventListener('click', () => handleDeleteTask(task));

    actions.append(editBtn, commentsBtn, deleteBtn);
    card.append(main, actions);
    el.tasksList.appendChild(card);
  }
}

function renderComments() {
  el.commentsList.replaceChildren();

  if (state.activeComments.length === 0) {
    el.commentsEmpty.classList.remove('hidden');
    return;
  }
  el.commentsEmpty.classList.add('hidden');

  for (const comment of state.activeComments) {
    const item = createElement('article', 'comment-item');
    const header = createElement('div', 'comment-header');

    const left = createElement('div', '');
    const authorName = comment.username || `User #${comment.user_id}`;
    left.appendChild(createElement('span', 'comment-author', authorName));
    left.appendChild(createElement('span', 'comment-time', ` · ${formatDateTime(comment.created_at)}`));

    const deleteBtn = createElement('button', 'btn btn-danger-outline btn-sm', 'Delete');
    deleteBtn.type = 'button';
    deleteBtn.addEventListener('click', () => handleDeleteComment(comment.comment_id));

    header.append(left, deleteBtn);

    const body = createElement('p', 'comment-body', comment.comment_text);
    item.append(header, body);
    el.commentsList.appendChild(item);
  }
}

function renderNotifications() {
  el.notificationsList.replaceChildren();

  const unreadCount = state.notifications.filter((n) => !n.is_read).length;
  el.unreadBadge.textContent = String(unreadCount);
  el.unreadBadge.classList.toggle('hidden', unreadCount === 0);

  if (state.notifications.length === 0) {
    el.notificationsEmpty.classList.remove('hidden');
    return;
  }
  el.notificationsEmpty.classList.add('hidden');

  for (const notification of state.notifications) {
    const isUnread = !notification.is_read;
    const item = createElement('article', `notification-item${isUnread ? ' unread' : ''}`);
    item.appendChild(createElement('p', 'notification-message', notification.message));

    const footer = createElement('div', 'notification-footer');
    footer.appendChild(createElement('span', 'notification-time', formatDateTime(notification.created_at)));

    const btns = createElement('div', 'action-buttons');
    if (isUnread) {
      const markReadBtn = createElement('button', 'btn btn-secondary btn-sm', 'Mark Read');
      markReadBtn.type = 'button';
      markReadBtn.addEventListener('click', () => handleMarkNotificationRead(notification.notification_id));
      btns.appendChild(markReadBtn);
    }

    const deleteBtn = createElement('button', 'btn btn-danger-outline btn-sm', 'Delete');
    deleteBtn.type = 'button';
    deleteBtn.addEventListener('click', () => handleDeleteNotification(notification.notification_id));
    btns.appendChild(deleteBtn);

    footer.appendChild(btns);
    item.appendChild(footer);
    el.notificationsList.appendChild(item);
  }
}

// =========================
// 7. Modals & Drawer Controls
// =========================
function toggleProjectForm(show) {
  el.projectForm.classList.toggle('hidden', !show);
  if (show) {
    el.projectName.focus();
  } else {
    el.projectForm.reset();
  }
}

function openTaskModal(task = null) {
  if (state.projects.length === 0) {
    showToast('Create a project first before adding tasks.', 'error');
    toggleProjectForm(true);
    return;
  }

  el.taskForm.reset();
  renderProjectSelectOptions();

  if (task) {
    el.taskModalTitle.textContent = 'Edit Task';
    el.saveTaskBtn.textContent = 'Update Task';
    el.taskIdInput.value = String(task.task_id);
    el.taskProjectInput.value = String(task.project_id);
    el.taskTitleInput.value = task.title || '';
    el.taskDescriptionInput.value = task.description || '';
    el.taskStatusInput.value = task.status || 'todo';
    el.taskPriorityInput.value = task.priority || 'medium';
    el.taskAssigneeInput.value = task.assigned_to ? String(task.assigned_to) : '';
    el.taskDueDateInput.value = formatDateOnly(task.due_date);
  } else {
    el.taskModalTitle.textContent = 'Create Task';
    el.saveTaskBtn.textContent = 'Create Task';
    el.taskIdInput.value = '';
    el.taskProjectInput.value = state.filters.projectId || String(state.projects[0].project_id);
    el.taskStatusInput.value = 'todo';
    el.taskPriorityInput.value = 'medium';
  }

  el.taskModal.classList.remove('hidden');
  el.taskTitleInput.focus();
}

function closeTaskModal() {
  el.taskModal.classList.add('hidden');
  el.taskForm.reset();
  el.taskIdInput.value = '';
}

function openCommentsModal(task) {
  state.activeCommentsTaskId = task.task_id;
  state.activeComments = [];
  el.commentsModalTitle.textContent = `Comments — ${task.title}`;
  el.commentsTaskMeta.textContent = `Project: ${task.project_name || `#${task.project_id}`} · Status: ${STATUS_LABELS[task.status] || task.status}`;
  el.commentTextInput.value = '';
  renderComments();
  el.commentsModal.classList.remove('hidden');
  el.commentTextInput.focus();
  loadComments(task.task_id);
}

function closeCommentsModal() {
  el.commentsModal.classList.add('hidden');
  state.activeCommentsTaskId = null;
  state.activeComments = [];
  el.commentForm.reset();
}

function openNotificationsDrawer() {
  el.notificationsBackdrop.classList.remove('hidden');
  el.notificationsPanel.classList.remove('hidden');
  el.toggleNotificationsBtn.setAttribute('aria-expanded', 'true');
  loadNotifications();
}

function closeNotificationsDrawer() {
  el.notificationsBackdrop.classList.add('hidden');
  el.notificationsPanel.classList.add('hidden');
  el.toggleNotificationsBtn.setAttribute('aria-expanded', 'false');
}

// =========================
// 8. Form & Action Handlers
// =========================
async function handleUserSwitch(event) {
  event.preventDefault();
  const parsed = Number(el.activeUserIdInput.value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    showToast('User ID must be a positive whole number.', 'error');
    el.activeUserIdInput.value = String(state.activeUserId);
    return;
  }

  state.activeUserId = parsed;
  saveStoredUserId(parsed);
  syncUserHints();
  showToast(`Switched active User ID to ${parsed}.`, 'info');
  await loadNotifications();
}

async function handleCreateProject(event) {
  event.preventDefault();
  const projectName = el.projectName.value.trim();
  const description = el.projectDescription.value.trim();

  if (!projectName) {
    showToast('Project name is required.', 'error');
    return;
  }

  el.saveProjectBtn.disabled = true;
  try {
    const created = await apiRequest('/api/projects', {
      method: 'POST',
      body: {
        project_name: projectName,
        description: description || null,
        owner_id: state.activeUserId,
      },
    });
    upsertById(state.projects, created, 'project_id', true);
    renderAll();
    toggleProjectForm(false);
    showToast(`Project "${created.project_name}" created.`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    el.saveProjectBtn.disabled = false;
  }
}

async function handleSaveTask(event) {
  event.preventDefault();
  const taskId = el.taskIdInput.value;
  const projectId = Number(el.taskProjectInput.value);
  const title = el.taskTitleInput.value.trim();
  const description = el.taskDescriptionInput.value.trim();
  const assigneeRaw = el.taskAssigneeInput.value.trim();
  const dueDate = el.taskDueDateInput.value;

  if (!projectId) {
    showToast('Please select a project.', 'error');
    return;
  }
  if (!title) {
    showToast('Task title is required.', 'error');
    return;
  }

  let assignedTo = null;
  if (assigneeRaw !== '') {
    const parsedAssignee = Number(assigneeRaw);
    if (!Number.isInteger(parsedAssignee) || parsedAssignee <= 0) {
      showToast('Assigned User ID must be a positive whole number.', 'error');
      return;
    }
    assignedTo = parsedAssignee;
  }

  const payload = {
    project_id: projectId,
    title,
    description: description || null,
    status: el.taskStatusInput.value,
    priority: el.taskPriorityInput.value,
    assigned_to: assignedTo,
    due_date: dueDate || null,
  };

  el.saveTaskBtn.disabled = true;
  try {
    if (taskId) {
      const updated = await apiRequest(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        body: payload,
      });
      upsertById(state.tasks, updated, 'task_id', true);
      showToast(`Task "${updated.title}" updated.`, 'success');
    } else {
      const created = await apiRequest('/api/tasks', {
        method: 'POST',
        body: payload,
      });
      upsertById(state.tasks, created, 'task_id', true);
      showToast(`Task "${created.title}" created.`, 'success');
    }

    renderAll();
    closeTaskModal();
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    el.saveTaskBtn.disabled = false;
  }
}

async function handleDeleteTask(task) {
  const confirmed = window.confirm(`Delete task "${task.title}"? This cannot be undone.`);
  if (!confirmed) return;

  try {
    await apiRequest(`/api/tasks/${task.task_id}`, { method: 'DELETE' });
    state.tasks = state.tasks.filter((t) => Number(t.task_id) !== Number(task.task_id));
    if (Number(state.activeCommentsTaskId) === Number(task.task_id)) {
      closeCommentsModal();
    }
    renderAll();
    showToast('Task deleted.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleAddComment(event) {
  event.preventDefault();
  if (!state.activeCommentsTaskId) return;

  const commentText = el.commentTextInput.value.trim();
  if (!commentText) {
    showToast('Comment cannot be empty.', 'error');
    return;
  }

  el.saveCommentBtn.disabled = true;
  try {
    const created = await apiRequest('/api/comments', {
      method: 'POST',
      body: {
        task_id: state.activeCommentsTaskId,
        user_id: state.activeUserId,
        comment_text: commentText,
      },
    });
    upsertById(state.activeComments, created, 'comment_id', false);
    renderComments();
    el.commentTextInput.value = '';
    showToast('Comment added.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    el.saveCommentBtn.disabled = false;
  }
}

async function handleDeleteComment(commentId) {
  const confirmed = window.confirm('Delete this comment?');
  if (!confirmed) return;

  try {
    await apiRequest(`/api/comments/${commentId}`, { method: 'DELETE' });
    state.activeComments = state.activeComments.filter(
      (c) => Number(c.comment_id) !== Number(commentId)
    );
    renderComments();
    showToast('Comment deleted.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleMarkNotificationRead(notificationId) {
  try {
    const updated = await apiRequest(`/api/notifications/${notificationId}/read`, {
      method: 'PATCH',
    });
    upsertById(state.notifications, updated, 'notification_id', false);
    renderNotifications();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleDeleteNotification(notificationId) {
  try {
    await apiRequest(`/api/notifications/${notificationId}`, { method: 'DELETE' });
    state.notifications = state.notifications.filter(
      (n) => Number(n.notification_id) !== Number(notificationId)
    );
    renderNotifications();
    showToast('Notification deleted.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// =========================
// 9. Socket.io Real-Time Sync
// =========================
function setSocketStatus(connected, label) {
  el.socketDot.classList.remove('connected', 'disconnected');
  el.socketDot.classList.add(connected ? 'connected' : 'disconnected');
  el.socketText.textContent = label;
}

function initSocket() {
  if (typeof window.io !== 'function') {
    setSocketStatus(false, 'Live Offline');
    return;
  }

  const socket = window.io(API_BASE);

  socket.on('connect', () => {
    setSocketStatus(true, 'Live Connected');
  });

  socket.on('disconnect', () => {
    setSocketStatus(false, 'Disconnected');
  });

  socket.on('connect_error', () => {
    setSocketStatus(false, 'Live Offline');
  });

  socket.on('projectCreated', (project) => {
    if (!project || !project.project_id) return;
    upsertById(state.projects, project, 'project_id', true);
    renderAll();
    showToast(`Live update: New project "${project.project_name}"`, 'info');
  });

  socket.on('taskCreated', (task) => {
    if (!task || !task.task_id) return;
    upsertById(state.tasks, task, 'task_id', true);
    renderAll();
    showToast(`Live update: Task created "${task.title}"`, 'info');
  });

  socket.on('taskUpdated', (task) => {
    if (!task || !task.task_id) return;
    upsertById(state.tasks, task, 'task_id', true);
    if (Number(state.activeCommentsTaskId) === Number(task.task_id)) {
      el.commentsModalTitle.textContent = `Comments — ${task.title}`;
      el.commentsTaskMeta.textContent = `Project: ${task.project_name || `#${task.project_id}`} · Status: ${STATUS_LABELS[task.status] || task.status}`;
    }
    renderAll();
    showToast(`Live update: Task updated "${task.title}"`, 'info');
  });

  socket.on('taskDeleted', (payload) => {
    if (!payload || !payload.task_id) return;
    state.tasks = state.tasks.filter((t) => Number(t.task_id) !== Number(payload.task_id));
    if (Number(state.activeCommentsTaskId) === Number(payload.task_id)) {
      closeCommentsModal();
      showToast('This task was deleted.', 'info');
    }
    if (Number(el.taskIdInput.value) === Number(payload.task_id)) {
      closeTaskModal();
    }
    renderAll();
  });

  socket.on('commentAdded', (comment) => {
    if (!comment || !comment.comment_id) return;
    if (Number(state.activeCommentsTaskId) === Number(comment.task_id)) {
      upsertById(state.activeComments, comment, 'comment_id', false);
      renderComments();
    }
  });

  socket.on('commentDeleted', (payload) => {
    if (!payload || !payload.comment_id) return;
    if (Number(state.activeCommentsTaskId) === Number(payload.task_id)) {
      state.activeComments = state.activeComments.filter(
        (c) => Number(c.comment_id) !== Number(payload.comment_id)
      );
      renderComments();
    }
  });

  socket.on('notificationCreated', (notification) => {
    if (!notification || !notification.notification_id) return;
    if (Number(notification.user_id) !== Number(state.activeUserId)) return;
    upsertById(state.notifications, notification, 'notification_id', true);
    renderNotifications();
    showToast(notification.message, 'info');
  });
}

// =========================
// 10. Event Binding & Init
// =========================
function bindEvents() {
  el.userSwitcherForm.addEventListener('submit', handleUserSwitch);

  el.toggleProjectFormBtn.addEventListener('click', () => {
    const isHidden = el.projectForm.classList.contains('hidden');
    toggleProjectForm(isHidden);
  });
  el.cancelProjectFormBtn.addEventListener('click', () => toggleProjectForm(false));
  el.projectForm.addEventListener('submit', handleCreateProject);

  el.clearProjectFilterBtn.addEventListener('click', () => {
    state.filters.projectId = '';
    el.filterProject.value = '';
    renderProjects();
    renderTasks();
  });

  el.filterProject.addEventListener('change', () => {
    state.filters.projectId = el.filterProject.value;
    renderProjects();
    renderTasks();
  });
  el.filterStatus.addEventListener('change', () => {
    state.filters.status = el.filterStatus.value;
    renderTasks();
  });
  el.filterPriority.addEventListener('change', () => {
    state.filters.priority = el.filterPriority.value;
    renderTasks();
  });
  el.resetTaskFiltersBtn.addEventListener('click', () => {
    state.filters = { projectId: '', status: '', priority: '' };
    el.filterProject.value = '';
    el.filterStatus.value = '';
    el.filterPriority.value = '';
    renderProjects();
    renderTasks();
  });

  el.openCreateTaskBtn.addEventListener('click', () => openTaskModal(null));
  el.closeTaskModalBtn.addEventListener('click', closeTaskModal);
  el.cancelTaskModalBtn.addEventListener('click', closeTaskModal);
  el.taskModal.addEventListener('click', (event) => {
    if (event.target === el.taskModal) closeTaskModal();
  });
  el.taskForm.addEventListener('submit', handleSaveTask);

  el.closeCommentsModalBtn.addEventListener('click', closeCommentsModal);
  el.commentsModal.addEventListener('click', (event) => {
    if (event.target === el.commentsModal) closeCommentsModal();
  });
  el.commentForm.addEventListener('submit', handleAddComment);

  el.toggleNotificationsBtn.addEventListener('click', () => {
    if (el.notificationsPanel.classList.contains('hidden')) {
      openNotificationsDrawer();
    } else {
      closeNotificationsDrawer();
    }
  });
  el.closeNotificationsBtn.addEventListener('click', closeNotificationsDrawer);
  el.notificationsBackdrop.addEventListener('click', closeNotificationsDrawer);
  el.refreshNotificationsBtn.addEventListener('click', loadNotifications);

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (!el.taskModal.classList.contains('hidden')) closeTaskModal();
    if (!el.commentsModal.classList.contains('hidden')) closeCommentsModal();
    if (!el.notificationsPanel.classList.contains('hidden')) closeNotificationsDrawer();
  });
}

async function init() {
  syncUserHints();
  bindEvents();
  initSocket();
  await Promise.all([loadProjects(), loadTasks(), loadNotifications()]);
}

init();
